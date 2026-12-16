// A nonactivating floating panel. Only an explicit request from the settings
// view borrows keyboard focus from the user's foreground application.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <fcntl.h>
#include <signal.h>
#include <sys/file.h>
#include <unistd.h>

static const CGFloat minWidth = 120, minHeight = 40, maxWidth = 900, maxHeight = 1600;

static CGFloat clamp(CGFloat n, CGFloat lo, CGFloat hi) {
  return MIN(MAX(n, lo), hi);
}

// The first visible frame is the primary display. On a changed desktop keep
// the display with the most overlap, or recover in the primary's top corner.
static NSRect visibleFrameFor(NSRect frame, NSArray<NSValue *> *screens) {
  NSRect visible = screens.firstObject.rectValue;
  CGFloat most = 0;
  for (NSValue *value in screens) {
    NSRect overlap = NSIntersectionRect(frame, value.rectValue);
    CGFloat area = overlap.size.width * overlap.size.height;
    if (area > most) { most = area; visible = value.rectValue; }
  }
  return visible;
}

static NSRect recoverFrame(NSRect frame, NSArray<NSValue *> *screens) {
  if (!screens.count) return frame;
  NSRect visible = visibleFrameFor(frame, screens);
  BOOL displaced = !NSIntersectsRect(frame, visible);
  CGFloat w = MIN(clamp(frame.size.width, minWidth, maxWidth), visible.size.width);
  CGFloat h = MIN(clamp(frame.size.height, minHeight, maxHeight), visible.size.height);
  CGFloat x = displaced ? NSMaxX(visible) - w - 24 : NSMinX(frame);
  CGFloat y = displaced ? NSMaxY(visible) - h - 24 : NSMaxY(frame) - h;
  return NSMakeRect(clamp(x, NSMinX(visible), NSMaxX(visible) - w),
                    clamp(y, NSMinY(visible), NSMaxY(visible) - h), w, h);
}

static NSArray<NSValue *> *visibleScreens(void) {
  NSMutableArray *frames = [NSMutableArray array];
  for (NSScreen *screen in NSScreen.screens) [frames addObject:[NSValue valueWithRect:screen.visibleFrame]];
  return frames;
}

// The pet window owns the whole 16:9 clip canvas, most of which is transparent.
// Only the character's central band (about 73% of the canvas height, resting
// on the HUD top) should accept clicks; the rest stays click-through.
static BOOL petPointInside(NSRect frame, NSPoint screenPoint) {
  if (frame.size.width <= 0 || frame.size.height <= 0) return NO;
  CGFloat nx = ((screenPoint.x - NSMinX(frame)) - frame.size.width * 0.5) / (frame.size.width * 0.34);
  CGFloat ny = ((screenPoint.y - NSMinY(frame)) - frame.size.height * 0.45) / (frame.size.height * 0.36);
  return nx * nx + ny * ny <= 1.0;
}

@interface QuotaPanel : NSPanel
@property BOOL settingsOpen;
@property (strong) NSEvent *mouseDownEvent;
@end

@implementation QuotaPanel
- (BOOL)canBecomeKeyWindow { return self.settingsOpen; }
- (BOOL)canBecomeMainWindow { return NO; }
- (void)sendEvent:(NSEvent *)event {
  // WebKit delivers its script message asynchronously. Keep the mouse down
  // that actually began the gesture in this window for AppKit's drag API.
  if (event.type == NSEventTypeLeftMouseDown) self.mouseDownEvent = event;
  if (event.type == NSEventTypeLeftMouseUp) self.mouseDownEvent = nil;
  [super sendEvent:event];
}
@end

// The pet must never take keyboard focus. It still receives mouse events for
// clicks and pointer-driven drags while its window is interactive.
@interface PetPanel : NSPanel
@property (strong) NSEvent *mouseDownEvent;
@property (copy) void (^rightClickHandler)(void);
@end

@implementation PetPanel
- (BOOL)canBecomeKeyWindow { return NO; }
- (BOOL)canBecomeMainWindow { return NO; }
- (void)sendEvent:(NSEvent *)event {
  if (event.type == NSEventTypeLeftMouseDown) self.mouseDownEvent = event;
  if (event.type == NSEventTypeLeftMouseUp) self.mouseDownEvent = nil;
  if (event.type == NSEventTypeRightMouseDown) {
    if (self.rightClickHandler) self.rightClickHandler();
    return;
  }
  [super sendEvent:event];
}
@end

@interface QuotaController : NSObject <NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler>
@property (strong) QuotaPanel *panel;
@property (strong) WKWebView *web;
@property (strong) NSVisualEffectView *glass;
@property BOOL titleVisible;
@property (strong) NSTimer *pointerTimer;
@property (copy) NSString *stateDir;
@property (copy) NSString *address;
@property NSRect compactFrame;
@property BOOL trackingSettingsDrag;
@property NSRect settingsDragStart;
@property NSRect compactDragStart;
@property (strong) PetPanel *petPanel;
@property (strong) WKWebView *petWeb;
@property (strong) NSTimer *petTimer;
@property (strong) NSTimer *petMoveTimer;
@property (strong) NSTimer *petHitTimer;
@property (strong) NSTimer *petDropTimer;
@property BOOL petDragging;
@property (copy) NSString *petCharacter;
@property (copy) NSString *petActivity;
@property (copy) NSString *petSizePreset;
@property (copy) NSString *petConfigKey;
@property BOOL petAllowLeave;
@property BOOL petBehind;
@property BOOL petGoBehind;
@property NSRect petMoveFrom;
@property NSRect petMoveTarget;
@property NSTimeInterval petMoveStarted;
@property NSTimeInterval petMoveDuration;
@property CGFloat petMoveSwingX;
@property CGFloat petMoveArc;
@property CGFloat petMoveDrop;
@property NSInteger petMoveCycles;
@property NSInteger petMoveDirection;
@end

@implementation QuotaController
- (NSString *)framePath { return [self.stateDir stringByAppendingPathComponent:@"float-window.json"]; }

- (NSRect)savedFrame {
  NSArray *screens = visibleScreens();
  NSData *data = [NSData dataWithContentsOfFile:self.framePath];
  NSDictionary *d = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
  if ([d isKindOfClass:NSDictionary.class]) {
    BOOL valid = YES;
    for (NSString *key in @[@"x", @"y", @"width", @"height"]) {
      id value = d[key];
      if (![value isKindOfClass:NSNumber.class] || !isfinite([value doubleValue])) valid = NO;
    }
    if (valid && [d[@"width"] doubleValue] > 0 && [d[@"height"] doubleValue] > 0) {
      return recoverFrame(NSMakeRect([d[@"x"] doubleValue], [d[@"y"] doubleValue],
                                     [d[@"width"] doubleValue], [d[@"height"] doubleValue]), screens);
    }
  }
  NSRect visible = [NSScreen mainScreen].visibleFrame;
  return recoverFrame(NSMakeRect(NSMaxX(visible) - 384, NSMaxY(visible) - minHeight - 24, 360, minHeight), screens);
}

- (void)saveFrame {
  NSRect f = self.panel.settingsOpen ? self.compactFrame : self.panel.frame;
  NSDictionary *d = @{ @"x": @(f.origin.x), @"y": @(f.origin.y), @"width": @(f.size.width), @"height": @(f.size.height) };
  NSData *data = [NSJSONSerialization dataWithJSONObject:d options:0 error:NULL];
  [data writeToFile:self.framePath atomically:YES];
}

- (void)windowDidMove:(NSNotification *)n {
  if (self.trackingSettingsDrag) {
    NSRect start = self.settingsDragStart, moved = self.panel.frame;
    self.compactFrame = recoverFrame(NSOffsetRect(self.compactDragStart, NSMinX(moved) - NSMinX(start),
                                                  NSMaxY(moved) - NSMaxY(start)), visibleScreens());
  }
  [self saveFrame];
  [self petHudChanged];
}
- (void)windowDidResize:(NSNotification *)n { [self saveFrame]; [self petHudChanged]; }
- (void)applicationWillTerminate:(NSNotification *)n {
  [self saveFrame];
  [self.petTimer invalidate];
  [self destroyPet];
}
- (void)applicationDidChangeScreenParameters:(NSNotification *)n {
  self.trackingSettingsDrag = NO;
  NSArray *screens = visibleScreens();
  if (self.panel.settingsOpen) self.compactFrame = recoverFrame(self.compactFrame, screens);
  [self.panel setFrame:recoverFrame(self.panel.frame, screens) display:YES];
  [self saveFrame];
  [self petHudChanged];
}

- (void)setSettingsOpen:(BOOL)open {
  if (self.panel.settingsOpen == open) return;
  self.trackingSettingsDrag = NO;
  if (open) {
    self.compactFrame = self.panel.frame;
    self.panel.settingsOpen = YES;
    [self.panel makeKeyWindow];
    [self.panel makeFirstResponder:self.web];
  } else {
    self.panel.settingsOpen = NO;
    // Ordering out releases AppKit's nonactivating-panel keyboard focus.
    if (self.panel.isKeyWindow) [self.panel orderOut:nil];
    [self.panel setFrame:recoverFrame(self.compactFrame, visibleScreens()) display:YES];
    [self.panel orderFrontRegardless];
    [self saveFrame];
  }
}

- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)m {
  if ([m.name isEqualToString:@"pet"]) {
    if (![m.body isKindOfClass:NSDictionary.class]) return;
    NSDictionary *pb = m.body;
    if ([pb[@"op"] isEqual:@"motion"] && [pb[@"kind"] isKindOfClass:NSString.class]) {
      double ms = [pb[@"duration"] isKindOfClass:NSNumber.class] ? [pb[@"duration"] doubleValue] : 3000;
      [self petMotion:pb[@"kind"] duration:ms];
    } else if ([pb[@"op"] isEqual:@"petDrag"]) {
      [self petBeginDrag];
    }
    return;
  }
  if (!m.frameInfo.isMainFrame || ![m.body isKindOfClass:NSDictionary.class]) return;
  NSDictionary *body = m.body;
  id op = body[@"op"];
  if ([op isEqual:@"drag"]) {
    NSEvent *down = self.panel.mouseDownEvent;
    if (!down || !(NSEvent.pressedMouseButtons & 1)) return;
    self.trackingSettingsDrag = self.panel.settingsOpen;
    self.settingsDragStart = self.panel.frame;
    self.compactDragStart = self.compactFrame;
    // AppKit hands off to WindowServer and returns immediately. Movement
    // notifications continue updating the saved compact location afterward.
    [self.panel performWindowDragWithEvent:down];
    self.panel.mouseDownEvent = nil;
  } else if ([op isEqual:@"settings"] && [body[@"open"] isKindOfClass:NSNumber.class]) {
    [self setSettingsOpen:[body[@"open"] boolValue]];
  } else if ([op isEqual:@"menu"]) {
    [self showMenu];
  } else if ([op isEqual:@"close"]) {
    [NSApp terminate:nil];
  } else if ([op isEqual:@"fit"] && [body[@"height"] isKindOfClass:NSNumber.class] && isfinite([body[@"height"] doubleValue])) {
    self.trackingSettingsDrag = NO;
    NSRect frame = self.panel.frame;
    NSArray *screens = visibleScreens();
    BOOL titleChanged = NO;
    if ([body[@"titleVisible"] isKindOfClass:NSNumber.class]) {
      BOOL visible = [body[@"titleVisible"] boolValue];
      titleChanged = visible != self.titleVisible;
      self.titleVisible = visible;
    }
    if (body[@"style"]) {
      self.glass.hidden = ![body[@"style"] isEqual:@"glass"] || self.panel.settingsOpen || NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency;
    }
    CGFloat max = MIN(maxHeight, visibleFrameFor(frame, screens).size.height - 24);
    if (!max) return;
    CGFloat height = MIN(clamp([body[@"height"] doubleValue], minHeight, maxHeight), max);
    NSNumber *width = body[@"width"];
    // The page asks for a width that fits its content (numbers adapts to the
    // longest row); anything sane is accepted and clamped by clamp().
    NSInteger asked = [width isKindOfClass:NSNumber.class] ? width.integerValue : 0;
    CGFloat preferred = (asked >= 120 && asked <= maxWidth) ? asked : frame.size.width;
    if (fabs(frame.size.height - height) > 0.5 || fabs(frame.size.width - preferred) > 0.5) {
      frame.size.width = preferred;
      // When the toolbar appears above the rows, leave the body under the pointer.
      if (!titleChanged || self.panel.settingsOpen) frame.origin.y += frame.size.height - height;
      frame.size.height = height;
      [self.panel setFrame:recoverFrame(frame, screens) display:YES];
    }
  } else if ([op isEqual:@"reload"]) {
    [self load];
  } else if ([op isEqual:@"petEvent"] && [body[@"event"] isKindOfClass:NSString.class]) {
    if ([body[@"event"] isEqual:@"refresh"]) [self petRefreshEvent];
  }
}

// The window is a card, not a document: its right click is the small menu
// people expect from one (open the plugin page, refresh, quit).
- (void)showMenu {
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@""];
  // The service writes Magpie's language here; the menu speaks it too.
  NSString *lang = [NSString stringWithContentsOfFile:[self.stateDir stringByAppendingPathComponent:@"lang"]
                                             encoding:NSUTF8StringEncoding error:nil];
  lang = [lang stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
  NSDictionary<NSString *, NSArray<NSString *> *> *labels = @{
    @"en": @[@"Open Magpie", @"Refresh data", @"Quit"],
    @"zh-TW": @[@"開啟 Magpie", @"重新整理資料", @"結束"],
    @"ja": @[@"Magpie を開く", @"データを更新", @"終了"],
    @"de": @[@"Magpie öffnen", @"Daten aktualisieren", @"Beenden"],
  };
  NSArray<NSString *> *titles = labels[lang] ?: @[@"打开 Magpie", @"刷新数据", @"退出"];
  NSArray<NSArray<NSString *> *> *items = @[
    @[titles[0], @"settings"],
    @[titles[1], @"refresh"],
    @[titles[2], @"close"],
  ];
  for (NSArray<NSString *> *pair in items) {
    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:pair[0] action:@selector(menuPicked:) keyEquivalent:@""];
    item.target = self;
    item.representedObject = pair[1];
    [menu addItem:item];
  }
  NSPoint screen = [NSEvent mouseLocation];
  NSPoint inWindow = [self.panel convertPointFromScreen:screen];
  NSPoint inWeb = [self.web convertPoint:inWindow fromView:nil];
  [menu popUpMenuPositioningItem:nil atLocation:inWeb inView:self.web];
}

- (void)menuPicked:(NSMenuItem *)item {
  NSString *action = [item.representedObject isKindOfClass:NSString.class] ? item.representedObject : @"";
  NSString *js = [NSString stringWithFormat:@"window.qhudMenu && window.qhudMenu('%@')", action];
  [self.web evaluateJavaScript:js completionHandler:nil];
}


- (CGFloat)petCharHeight {
  // The visible character height follows the HUD width; the manual preset
  // scales the whole pet. Clips keep the character at ~73% of a 16:9 canvas,
  // so the window is sized around it instead of being a square.
  CGFloat base = clamp(self.panel.frame.size.width * 0.28, 56, 120);
  CGFloat factor = [self.petSizePreset isEqualToString:@"small"] ? 0.8 :
                   ([self.petSizePreset isEqualToString:@"large"] ? 1.25 : 1.0);
  return round(clamp(base * factor, 44, 160));
}

- (NSSize)petWindowSize {
  CGFloat height = round([self petCharHeight] / 0.733);
  return NSMakeSize(round(height * 16.0 / 9.0), height);
}

- (NSRect)petHomeFrame {
  NSSize size = [self petWindowSize];
  NSRect p = self.panel.frame;
  NSRect screen = visibleFrameFor(p, visibleScreens());
  CGFloat w = size.width, h = size.height;
  CGFloat cx = NSMinX(p) + p.size.width * 0.22;
  // Character feet (~8.3% up the canvas) rest on the top edge of the HUD.
  NSRect f = NSMakeRect(cx - w / 2, NSMaxY(p) - 0.083 * h, w, h);
  if (NSMaxY(f) > NSMaxY(screen)) {
    // No room above: hang below the window, head just under its bottom edge.
    f.origin.y = NSMinY(p) - 0.817 * h;
  }
  f.origin.x = clamp(NSMinX(f), NSMinX(screen), NSMaxX(screen) - w);
  f.origin.y = clamp(NSMinY(f), NSMinY(screen), NSMaxY(screen) - h);
  return NSIntegralRect(f);
}

- (NSRect)petPeekTopFrame {
  NSSize size = [self petWindowSize];
  NSRect p = self.panel.frame;
  NSRect f = NSMakeRect(NSMidX(p) - size.width * 0.35, NSMaxY(p) - 0.45 * size.height,
                        size.width, size.height);
  NSRect screen = visibleFrameFor(p, visibleScreens());
  f.origin.x = clamp(NSMinX(f), NSMinX(screen), NSMaxX(screen) - size.width);
  f.origin.y = clamp(NSMinY(f), NSMinY(screen), NSMaxY(screen) - size.height);
  return NSIntegralRect(f);
}

- (NSRect)petPeekSideFrame {
  NSSize size = [self petWindowSize];
  NSRect p = self.panel.frame;
  NSRect f = NSMakeRect(NSMaxX(p) - 0.42 * size.width,
                        NSMinY(p) + p.size.height - 0.48 * size.height,
                        size.width, size.height);
  NSRect screen = visibleFrameFor(p, visibleScreens());
  f.origin.x = clamp(NSMinX(f), NSMinX(screen), NSMaxX(screen) - size.width);
  f.origin.y = clamp(NSMinY(f), NSMinY(screen), NSMaxY(screen) - size.height);
  return NSIntegralRect(f);
}

- (NSRect)petHideFrame {
  NSSize size = [self petWindowSize];
  NSRect p = self.panel.frame;
  NSRect f = NSMakeRect(NSMidX(p) - size.width / 2, NSMidY(p) - size.height / 2,
                        size.width, size.height);
  NSRect screen = visibleFrameFor(p, visibleScreens());
  f.origin.x = clamp(NSMinX(f), NSMinX(screen), NSMaxX(screen) - size.width);
  f.origin.y = clamp(NSMinY(f), NSMinY(screen), NSMaxY(screen) - size.height);
  return NSIntegralRect(f);
}

- (void)orderPetBehind:(BOOL)behind {
  if (!self.petPanel) return;
  self.petBehind = behind;
  if (behind) [self.petPanel orderWindow:NSWindowBelow relativeTo:self.panel.windowNumber];
  else [self.petPanel orderWindow:NSWindowAbove relativeTo:self.panel.windowNumber];
}

- (void)createPet {
  if (self.petPanel) return;
  NSString *base = self.address ?: @"";
  if (![base hasSuffix:@"/"]) base = [base stringByAppendingString:@"/"];
  NSURL *url = [NSURL URLWithString:[base stringByAppendingString:@"pet"]];
  // Only an http(s) host serves /pet. A development probe that parks the panel
  // on about:blank must not spawn a second idle WebView process.
  if (!url || !([url.scheme isEqualToString:@"http"] || [url.scheme isEqualToString:@"https"])) return;
  NSRect f = [self petHomeFrame];
  PetPanel *pet = [[PetPanel alloc] initWithContentRect:f
      styleMask:(NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel)
        backing:NSBackingStoreBuffered defer:NO];
  pet.opaque = NO;
  pet.backgroundColor = [NSColor clearColor];
  pet.hasShadow = NO;
  pet.level = NSFloatingWindowLevel;
  pet.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces |
      NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorStationary;
  pet.hidesOnDeactivate = NO;
  pet.releasedWhenClosed = NO;
  pet.ignoresMouseEvents = YES;
  WKWebViewConfiguration *config = [WKWebViewConfiguration new];
  config.websiteDataStore = [WKWebsiteDataStore nonPersistentDataStore];
  [config.userContentController addScriptMessageHandler:self name:@"pet"];
  if (@available(macOS 10.12, *)) config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
  self.petWeb = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, f.size.width, f.size.height) configuration:config];
  self.petWeb.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  self.petWeb.navigationDelegate = self;
  self.petWeb.underPageBackgroundColor = [NSColor clearColor];
  @try { [self.petWeb setValue:@NO forKey:@"drawsBackground"]; } @catch (NSException *e) { }
  pet.contentView = self.petWeb;
  self.petPanel = pet;
  self.petBehind = NO;
  self.petConfigKey = nil;
  self.petMoveTimer = nil;
  self.petDragging = NO;
  __weak QuotaController *weak = self;
  pet.rightClickHandler = ^{ [weak showPetMenu]; };
  // Only the character itself (not the 16:9 transparent margins) accepts clicks.
  self.petHitTimer = [NSTimer timerWithTimeInterval:1.0 / 30.0 target:self selector:@selector(petHitTick:) userInfo:nil repeats:YES];
  [[NSRunLoop mainRunLoop] addTimer:self.petHitTimer forMode:NSRunLoopCommonModes];
  [self.petWeb loadRequest:[NSURLRequest requestWithURL:url]];
  [pet orderFrontRegardless];
}

- (void)destroyPet {
  [self.petMoveTimer invalidate];
  self.petMoveTimer = nil;
  [self.petHitTimer invalidate];
  self.petHitTimer = nil;
  [self.petDropTimer invalidate];
  self.petDropTimer = nil;
  self.petDragging = NO;
  NSPanel *pet = self.petPanel;
  WKWebView *web = self.petWeb;
  self.petPanel = nil;
  self.petWeb = nil;
  self.petBehind = NO;
  self.petConfigKey = nil;
  if (web) {
    web.navigationDelegate = nil;
    @try { [web.configuration.userContentController removeScriptMessageHandlerForName:@"pet"]; } @catch (NSException *e) { }
    [web stopLoading];
    // Tear down the video/web process surface before the window goes away;
    // otherwise a hidden panel can keep a WindowServer surface alive and the
    // next enable would stack a second pet on top of the old one.
    [web loadHTMLString:@"<html><body style='background:transparent'></body></html>" baseURL:nil];
    [web removeFromSuperview];
  }
  if (pet) {
    pet.ignoresMouseEvents = YES;
    pet.alphaValue = 0;
    [pet orderOut:nil];
    pet.contentView = nil;
    [pet close];
  }
}

- (NSDictionary *)petSettings {
  NSString *path = [self.stateDir stringByAppendingPathComponent:@"pet.json"];
  NSData *data = [NSData dataWithContentsOfFile:path];
  NSDictionary *d = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
  if (![d isKindOfClass:NSDictionary.class]) d = nil;
  BOOL enabled = d[@"enabled"] ? [d[@"enabled"] boolValue] : YES;
  NSString *character = [d[@"character"] isKindOfClass:NSString.class] ? d[@"character"] : @"dafeiyu";
  NSString *size = [d[@"size"] isKindOfClass:NSString.class] ? d[@"size"] : @"medium";
  if (![@[@"small", @"medium", @"large"] containsObject:size]) size = @"medium";
  NSString *activity = [d[@"activity"] isKindOfClass:NSString.class] ? d[@"activity"] : @"normal";
  if (![@[@"quiet", @"normal", @"playful"] containsObject:activity]) activity = @"normal";
  BOOL allowLeave = d[@"allowLeave"] ? [d[@"allowLeave"] boolValue] : NO;
  return @{ @"enabled": @(enabled), @"character": character, @"size": size,
            @"activity": activity, @"allowLeave": @(allowLeave) };
}

- (void)applyPetConfigure {
  if (!self.petWeb || !self.petWeb.URL) return;
  NSString *key = [NSString stringWithFormat:@"%@|%@|%d", self.petCharacter ?: @"dafeiyu",
                   self.petActivity ?: @"normal", self.petAllowLeave ? 1 : 0];
  if ([key isEqualToString:self.petConfigKey ?: @""]) return;
  self.petConfigKey = key;
  NSDictionary *cfg = @{ @"character": self.petCharacter ?: @"dafeiyu",
                         @"activity": self.petActivity ?: @"normal",
                         @"allowLeave": @(self.petAllowLeave) };
  NSData *data = [NSJSONSerialization dataWithJSONObject:cfg options:0 error:NULL];
  NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  NSString *js = [NSString stringWithFormat:@"window.qpet && window.qpet.configure(%@)", json];
  [self.petWeb evaluateJavaScript:js completionHandler:nil];
}

- (void)petResetToHome {
  if (!self.petPanel) return;
  [self.petMoveTimer invalidate];
  self.petMoveTimer = nil;
  [self orderPetBehind:NO];
  [self.petPanel setFrame:[self petHomeFrame] display:YES];
}

- (void)petHudChanged {
  if (!self.petPanel || self.petDragging) return;
  if (self.petMoveTimer) { [self.petMoveTimer invalidate]; self.petMoveTimer = nil; }
  [self orderPetBehind:NO];
  [self.petPanel setFrame:[self petHomeFrame] display:YES];
}

- (void)petMotion:(NSString *)kind duration:(double)ms {
  if (!self.petPanel || self.petDragging) return;
  NSSize size = [self petWindowSize];
  NSRect from = self.petPanel.frame;
  NSRect home = [self petHomeFrame];
  double seconds = clamp(ms / 1000.0, 0.8, 10.0);
  BOOL toBehind = NO;
  NSRect target = home;
  double duration = 0;
  CGFloat swingX = 0, arc = 0, drop = 0;
  NSInteger cycles = 1;
  CGFloat ch = [self petCharHeight];
  self.petMoveDirection = self.petMoveDirection == 0 ? 1 : -self.petMoveDirection;

  if ([kind isEqualToString:@"peek"]) {
    toBehind = YES; target = [self petPeekTopFrame]; duration = MIN(0.65, MAX(0.35, seconds * 0.35));
  } else if ([kind isEqualToString:@"peek-side"]) {
    toBehind = YES; target = [self petPeekSideFrame]; duration = MIN(0.65, MAX(0.35, seconds * 0.35));
  } else if ([kind isEqualToString:@"hide"]) {
    toBehind = YES; target = [self petHideFrame]; duration = MIN(0.65, MAX(0.35, seconds * 0.35));
  } else if ([kind isEqualToString:@"walk"]) {
    swingX = (self.petAllowLeave ? 2.4 : 0.95) * ch * self.petMoveDirection;
    cycles = 1; duration = MIN(seconds, 6.0);
  } else if ([kind isEqualToString:@"run"]) {
    swingX = (self.petAllowLeave ? 4.2 : 1.6) * ch * self.petMoveDirection;
    cycles = 2; duration = MIN(seconds, 5.0);
  } else if ([kind isEqualToString:@"jump"]) {
    arc = 0.42 * ch; swingX = 0.35 * ch * self.petMoveDirection; cycles = 1; duration = MIN(seconds, 3.5);
  } else if ([kind isEqualToString:@"leap"]) {
    arc = 0.42 * ch; swingX = (self.petAllowLeave ? 3.6 : 2.0) * ch * self.petMoveDirection;
    cycles = 1; duration = MIN(seconds, 4.0);
  } else if ([kind isEqualToString:@"fall"]) {
    drop = 0.24 * ch; duration = MIN(seconds, 3.0);
  } else if ([kind isEqualToString:@"land"]) {
    drop = 0.06 * ch; duration = MIN(MAX(seconds, 0.5), 1.4);
  } else {
    // idle / wave / dance / sleep / spin / signature: stay or return home.
    duration = (!self.petBehind && NSEqualRects(NSIntegralRect(from), NSIntegralRect(home))) ? 0 : 0.5;
  }
  target.size = size;
  // Only skip the timer when there is no path to play. walk/run/jump/leap/fall/land
  // all end back at home, so comparing from/target alone wrongly skipped them.
  if (NSEqualRects(NSIntegralRect(from), NSIntegralRect(target)) && self.petBehind == toBehind &&
      swingX == 0 && arc == 0 && drop == 0) {
    [self.petPanel setFrame:target display:YES];
    return;
  }
  self.petMoveFrom = from;
  self.petMoveTarget = target;
  self.petMoveDuration = duration > 0 ? duration : 0.45;
  self.petMoveStarted = NSProcessInfo.processInfo.systemUptime;
  self.petMoveSwingX = swingX;
  self.petMoveArc = arc;
  self.petMoveDrop = drop;
  self.petMoveCycles = cycles;
  self.petGoBehind = toBehind;
  if (toBehind) [self.petPanel orderWindow:NSWindowBelow relativeTo:self.panel.windowNumber];
  else if (!self.petBehind) [self.petPanel orderWindow:NSWindowAbove relativeTo:self.panel.windowNumber];
  // When leaving the hiding spot, stay below the HUD until the pet is clear.
  [self.petMoveTimer invalidate];
  self.petMoveTimer = [NSTimer timerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(petMoveTick:) userInfo:nil repeats:YES];
  [[NSRunLoop mainRunLoop] addTimer:self.petMoveTimer forMode:NSRunLoopCommonModes];
}

- (void)petMoveTick:(NSTimer *)timer {
  if (!self.petPanel) { [timer invalidate]; self.petMoveTimer = nil; return; }
  NSTimeInterval elapsed = NSProcessInfo.processInfo.systemUptime - self.petMoveStarted;
  CGFloat t = self.petMoveDuration > 0 ? (CGFloat)(elapsed / self.petMoveDuration) : 1.0;
  if (t >= 1.0) {
    [self.petPanel setFrame:self.petMoveTarget display:YES];
    [timer invalidate];
    self.petMoveTimer = nil;
    if (!self.petGoBehind) [self.petPanel orderWindow:NSWindowAbove relativeTo:self.panel.windowNumber];
    self.petBehind = self.petGoBehind;
    return;
  }
  CGFloat e = t * t * (3 - 2 * t);
  CGFloat x = self.petMoveFrom.origin.x + (self.petMoveTarget.origin.x - self.petMoveFrom.origin.x) * e;
  CGFloat y = self.petMoveFrom.origin.y + (self.petMoveTarget.origin.y - self.petMoveFrom.origin.y) * e;
  if (self.petMoveArc != 0) y += self.petMoveArc * 4 * t * (1 - t);
  if (self.petMoveSwingX != 0) x += self.petMoveSwingX * sin(self.petMoveCycles * M_PI * t);
  if (self.petMoveDrop != 0) y -= self.petMoveDrop * sin(M_PI * t);
  NSRect f = NSMakeRect(round(x), round(y), self.petMoveTarget.size.width, self.petMoveTarget.size.height);
  [self.petPanel setFrame:f display:YES];
}

- (void)petHitTick:(NSTimer *)timer {
  if (!self.petPanel) { [timer invalidate]; self.petHitTimer = nil; return; }
  if (self.petDragging) return;
  BOOL hit = !self.petBehind && petPointInside(self.petPanel.frame, NSEvent.mouseLocation);
  BOOL ignore = !hit;
  if (self.petPanel.ignoresMouseEvents != ignore) self.petPanel.ignoresMouseEvents = ignore;
}

- (void)petBeginDrag {
  if (!self.petPanel || self.petDragging) return;
  NSEvent *down = self.petPanel.mouseDownEvent;
  if (!down || !(NSEvent.pressedMouseButtons & 1)) return;
  self.petPanel.mouseDownEvent = nil;
  self.petDragging = YES;
  [self.petMoveTimer invalidate];
  self.petMoveTimer = nil;
  // Freeze page timers; native motion messages are ignored while held.
  [self.petWeb evaluateJavaScript:@"window.qpet&&window.qpet.nativePickup()" completionHandler:nil];
  // performWindowDragWithEvent: hands the drag to WindowServer and returns
  // immediately. Wait for the mouse button to come up before landing the pet.
  [self.petPanel performWindowDragWithEvent:down];
  [self.petDropTimer invalidate];
  self.petDropTimer = [NSTimer timerWithTimeInterval:0.05 target:self selector:@selector(petDropTick:) userInfo:nil repeats:YES];
  [[NSRunLoop mainRunLoop] addTimer:self.petDropTimer forMode:NSRunLoopCommonModes];
}

- (void)petDropTick:(NSTimer *)timer {
  if (!self.petPanel) { [timer invalidate]; self.petDropTimer = nil; return; }
  if (NSEvent.pressedMouseButtons & 1) return;
  [timer invalidate];
  self.petDropTimer = nil;
  self.petDragging = NO;
  if (!self.petPanel || !self.petWeb) return;
  // The page's landing reaction asks the helper for the drop-to-home motion.
  [self.petWeb evaluateJavaScript:@"window.qpet&&window.qpet.nativeReaction('land',900)" completionHandler:nil];
}

- (void)petRefreshEvent {
  if (!self.petWeb) return;
  [self.petWeb evaluateJavaScript:@"window.qpet&&window.qpet.event('refresh')" completionHandler:nil];
}

- (void)showPetMenu {
  if (!self.petPanel || !self.petWeb || !self.petWeb.URL) return;
  NSString *lang = [NSString stringWithContentsOfFile:[self.stateDir stringByAppendingPathComponent:@"lang"]
                                             encoding:NSUTF8StringEncoding error:nil];
  lang = [lang stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
  NSDictionary<NSString *, NSArray<NSString *> *> *labels = @{
    @"en": @[@"Switch character", @"Quiet mode", @"Normal activity", @"Random trick", @"Hide pet"],
    @"zh-TW": @[@"切換角色", @"安靜模式", @"恢復活躍", @"隨機表演", @"隱藏桌寵"],
    @"ja": @[@"キャラクターを切り替え", @"おとなしくする", @"ふつうにもどす", @"おまかせ芸", @"ペットを隠す"],
    @"de": @[@"Charakter wechseln", @"Ruhig-Modus", @"Normalbetrieb", @"Zufallstrick", @"Pet ausblenden"],
  };
  NSArray<NSString *> *titles = labels[lang] ?: @[@"切换角色", @"安静模式", @"恢复正常", @"随机表演", @"隐藏桌宠"];
  BOOL quiet = [self.petActivity isEqualToString:@"quiet"];
  NSArray<NSArray<NSString *> *> *items = @[
    @[titles[0], @"next"],
    @[quiet ? titles[2] : titles[1], @"quiet"],
    @[titles[3], @"trick"],
    @[titles[4], @"hide"],
  ];
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@""];
  for (NSArray<NSString *> *pair in items) {
    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:pair[0] action:@selector(petMenuPicked:) keyEquivalent:@""];
    item.target = self;
    item.representedObject = pair[1];
    [menu addItem:item];
  }
  NSPoint screen = [NSEvent mouseLocation];
  NSPoint inWindow = [self.petPanel convertPointFromScreen:screen];
  NSPoint inWeb = [self.petWeb convertPoint:inWindow fromView:nil];
  [menu popUpMenuPositioningItem:nil atLocation:inWeb inView:self.petWeb];
}

- (void)petMenuPicked:(NSMenuItem *)item {
  NSString *action = [item.representedObject isKindOfClass:NSString.class] ? item.representedObject : @"";
  if (!action.length || !self.petWeb) return;
  NSString *js = [NSString stringWithFormat:@"window.qpet&&window.qpet.menu('%@')", action];
  [self.petWeb evaluateJavaScript:js completionHandler:nil];
}

- (void)syncPet {
  NSDictionary *s = [self petSettings];
  if (![s[@"enabled"] boolValue]) {
    [self destroyPet];
    return;
  }
  BOOL sizeChanged = ![self.petSizePreset isEqualToString:s[@"size"]];
  BOOL characterChanged = ![self.petCharacter isEqualToString:s[@"character"]];
  self.petSizePreset = s[@"size"];
  self.petActivity = s[@"activity"];
  self.petAllowLeave = [s[@"allowLeave"] boolValue];
  self.petCharacter = s[@"character"];
  if (!self.petPanel) [self createPet];
  if (sizeChanged) [self petHudChanged];
  if (characterChanged || sizeChanged) self.petConfigKey = nil;
  [self applyPetConfigure];
}

- (void)load {
  NSURL *url = [NSURL URLWithString:self.address];
  if (url) [self.web loadRequest:[NSURLRequest requestWithURL:url]];
}
- (void)webView:(WKWebView *)w didStartProvisionalNavigation:(WKNavigation *)n { if (w != self.petWeb) [self setSettingsOpen:NO]; }
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n {
  if (w == self.petWeb) { self.petConfigKey = nil; [self applyPetConfigure]; }
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w {
  if (w == self.petWeb) {
    NSString *base = self.address ?: @"";
    if (![base hasSuffix:@"/"]) base = [base stringByAppendingString:@"/"];
    NSURL *url = [NSURL URLWithString:[base stringByAppendingString:@"pet"]];
    if (url && self.petWeb) {
      self.petConfigKey = nil;
      [self.petWeb loadRequest:[NSURLRequest requestWithURL:url]];
    }
    return;
  }
  [self load];
}
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e {
  if (e.code == NSURLErrorCancelled) return;
  __weak QuotaController *weak = self;
  if (w == self.petWeb) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
      QuotaController *c = weak;
      if (!c.petWeb) return;
      NSString *base = c.address ?: @"";
      if (![base hasSuffix:@"/"]) base = [base stringByAppendingString:@"/"];
      NSURL *url = [NSURL URLWithString:[base stringByAppendingString:@"pet"]];
      if (url) [c.petWeb loadRequest:[NSURLRequest requestWithURL:url]];
    });
    return;
  }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ [weak load]; });
}

- (void)start {
  WKWebViewConfiguration *config = [WKWebViewConfiguration new];
  [config.userContentController addScriptMessageHandler:self name:@"frame"];
  config.websiteDataStore = [WKWebsiteDataStore nonPersistentDataStore];
  NSRect frame = [self savedFrame];
  self.web = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, frame.size.width, frame.size.height) configuration:config];
  self.web.navigationDelegate = self;
  self.web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  self.web.underPageBackgroundColor = [NSColor clearColor];
  @try { [self.web setValue:@NO forKey:@"drawsBackground"]; } @catch (NSException *e) { }

  self.panel = [[QuotaPanel alloc] initWithContentRect:frame
      styleMask:(NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel)
        backing:NSBackingStoreBuffered defer:NO];
  self.panel.opaque = NO;
  self.panel.backgroundColor = [NSColor clearColor];
  self.panel.hasShadow = YES;
  self.panel.becomesKeyOnlyIfNeeded = YES;
  self.panel.level = NSFloatingWindowLevel;
  self.panel.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces |
      NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorStationary;
  self.panel.hidesOnDeactivate = NO;
  self.panel.releasedWhenClosed = NO;
  NSView *content = [[NSView alloc] initWithFrame:self.web.bounds];
  self.glass = [[NSVisualEffectView alloc] initWithFrame:content.bounds];
  self.glass.material = NSVisualEffectMaterialHUDWindow;
  self.glass.blendingMode = NSVisualEffectBlendingModeBehindWindow;
  self.glass.state = NSVisualEffectStateActive;
  self.glass.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  self.glass.wantsLayer = YES;
  self.glass.layer.cornerRadius = 14;
  self.glass.layer.masksToBounds = YES;
  self.glass.hidden = YES;
  [content addSubview:self.glass];
  [content addSubview:self.web];
  self.panel.contentView = content;
  self.panel.minSize = NSMakeSize(minWidth, minHeight);
  self.panel.maxSize = NSMakeSize(maxWidth, maxHeight);
  self.panel.delegate = self;
  [self.panel orderFrontRegardless];
  [self load];
  [self syncPet];
  self.petTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 repeats:YES block:^(NSTimer *timer) {
    QuotaController *c = self;
    if (!c) { [timer invalidate]; return; }
    [c syncPet];
  }];
  // A nonactivating WKWebView can miss pointerleave when another app is
  // active. WindowServer coordinates are authoritative for auto collapse.
  __weak QuotaController *weak = self;
  self.pointerTimer = [NSTimer scheduledTimerWithTimeInterval:0.25 repeats:YES block:^(NSTimer *timer) {
    QuotaController *c = weak;
    if (!c) { [timer invalidate]; return; }
    BOOL inside = NSPointInRect(NSEvent.mouseLocation, c.panel.frame);
    NSString *js = [NSString stringWithFormat:@"window.dispatchEvent(new CustomEvent('native-pointer',{detail:{inside:%@}}));", inside ? @"true" : @"false"];
    [c.web evaluateJavaScript:js completionHandler:nil];
  }];
}
@end

// Hold a separate, permanent lock inode for the entire process lifetime. The
// owner alone publishes and removes float.pid. SIGKILL releases the lock too.
static char pidPath[PATH_MAX];
static void removePid(void) { unlink(pidPath); }

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc == 2 && strcmp(argv[1], "--check") == 0) { puts("ok"); return 0; }
    if (argc != 3) { fprintf(stderr, "usage: float-helper <url> <state-dir>\n"); return 2; }
    NSString *dir = [NSString stringWithUTF8String:argv[2]];
    int lock = open([[dir stringByAppendingPathComponent:@"float.lock"] fileSystemRepresentation], O_CREAT | O_RDWR | O_CLOEXEC, 0600);
    if (lock < 0) { perror("float.lock"); return 1; }
    if (flock(lock, LOCK_EX | LOCK_NB) < 0) return errno == EWOULDBLOCK ? 0 : 1;
    int pathLength = snprintf(pidPath, sizeof(pidPath), "%s/float.pid", argv[2]);
    if (pathLength < 0 || (size_t)pathLength >= sizeof(pidPath)) return 1;
    NSApplication *app = [NSApplication sharedApplication];
    [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
    __attribute__((objc_precise_lifetime)) QuotaController *controller = [QuotaController new];
    controller.address = [NSString stringWithUTF8String:argv[1]];
    controller.stateDir = dir;
    app.delegate = controller;
    // Deliver termination on AppKit's run loop. Stdio, Cocoa and atexit
    // cleanup must never run in an asynchronous POSIX signal handler.
    __attribute__((objc_precise_lifetime)) NSMutableArray *sources = [NSMutableArray array];
    for (NSNumber *number in @[@SIGTERM, @SIGINT, @SIGHUP, @SIGUSR1]) {
      int sig = number.intValue;
      signal(sig, SIG_IGN);
      dispatch_source_t source = dispatch_source_create(DISPATCH_SOURCE_TYPE_SIGNAL, sig, 0, dispatch_get_main_queue());
      dispatch_source_set_event_handler(source, ^{
        if (sig == SIGUSR1) {
          [controller setSettingsOpen:NO];
          [controller applicationDidChangeScreenParameters:[NSNotification notificationWithName:NSApplicationDidChangeScreenParametersNotification object:app]];
          [controller.panel orderFrontRegardless];
        } else {
          [NSApp terminate:nil];
        }
      });
      [sources addObject:source];
      dispatch_resume(source);
    }
    [controller start];
    if (![[NSString stringWithFormat:@"%d\nreopen-v1\n", getpid()] writeToFile:[NSString stringWithUTF8String:pidPath]
              atomically:YES encoding:NSUTF8StringEncoding error:NULL]) return 1;
    atexit(removePid);
    [app run];
  }
  return 0;
}
