import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { binaryPath, build, close, ensureLauncher, launcherPath, open, ownedBy, readPid, runningPid, sourcePath, status } from '../server/float.mjs';
import { stateDir } from '../server/paths.mjs';

const mac = { skip: process.platform !== 'darwin' && 'macOS only' };
const exec = promisify(execFile);

function sandbox(t) {
  const home = mkdtempSync(join(tmpdir(), 'quota hud native '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return { HOME: home, XDG_CONFIG_HOME: join(home, '.config'), CLAUDE_CONFIG_DIR: join(home, '.claude'), QHUD_STATE_DIR: join(home, 'state') };
}

test('build refreshes an old packaged binary and reuses a verified build', mac, (t) => {
  const env = sandbox(t);
  const { binary } = build(env);
  assert.equal(binary, binaryPath(env));
  assert.equal(spawnSync(binary, ['--check'], { encoding: 'utf8' }).stdout.trim(), 'ok');
  assert.equal(build(env).built, false);
  writeFileSync(binary + '.sha256', 'previous release');
  assert.equal(build(env).built, true);
  assert.equal(status(env).supported, true);
});

test('a stale PID or an unrelated command argument never identifies the panel', mac, async (t) => {
  const env = sandbox(t);
  build(env);
  const other = spawn('/bin/sh', ['-c', 'read value', binaryPath(env)], { stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(() => other.stdin.end());
  writeFileSync(join(stateDir(env), 'float.pid'), String(other.pid));
  assert.equal(runningPid(env), 0);
  assert.deepEqual(close(env), { closed: false });
  process.kill(other.pid, 0);
});

test('launcher preserves a same-name unrelated application', mac, (t) => {
  const env = sandbox(t);
  const info = join(launcherPath(env), 'Contents', 'Info.plist');
  mkdirSync(dirname(info), { recursive: true });
  writeFileSync(info, 'foreign');
  assert.throws(() => ensureLauncher('http://127.0.0.1:1234/', env), /同名应用/);
  assert.equal(readFileSync(info, 'utf8'), 'foreign');
});

test('LaunchServices reopens a terminated helper and repeated opens retain a single owner', mac, async (t) => {
  const env = sandbox(t);
  let requested = 0;
  const server = createServer(async (req, res) => {
    if (req.url === '/api/float' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      if (JSON.parse(body).open === true) { open(url, env); requested++; }
    }
    res.end('<html><title>Native fixture</title></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  try {
    ensureLauncher(url, env);
    const one = open(url, env);
    assert.equal(one.started, true);
    assert.equal(runningPid(env), one.pid);
    assert.deepEqual(open(url, env), { pid: one.pid, started: false });
    const duplicate = spawnSync(binaryPath(env), [url, stateDir(env)], { timeout: 3000 });
    assert.equal(duplicate.status, 0, duplicate.stderr?.toString());
    assert.equal(readPid(env), one.pid);
    assert.deepEqual(close(env), { closed: true });
    assert.equal(runningPid(env), 0);
    assert.equal(existsSync(join(stateDir(env), 'float.pid')), false);
    await exec('/usr/bin/open', ['-g', launcherPath(env)], { timeout: 12000 });
    // The launcher runs the panel itself: no HTTP route, nothing to authenticate.
    for (let attempt = 0; attempt < 80; attempt++) { const pid = runningPid(env); if (pid && pid !== one.pid) break; await new Promise(r => setTimeout(r, 100)); }
    assert.equal(requested, 0);
    assert.ok(runningPid(env));
    assert.notEqual(runningPid(env), one.pid);
  } finally {
    close(env);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

// Link the actual controller into a small native probe. Keyboard ownership is
// visible here without Accessibility permission or synthetic global input.
test('AppKit preserves compact frames and only grants keyboard focus to settings', mac, async (t) => {
  const env = sandbox(t);
  const probe = join(env.HOME, 'panel-test');
  const compile = spawnSync('/usr/bin/clang', ['-fobjc-arc', '-framework', 'Cocoa', '-framework', 'WebKit',
    '-I', dirname(sourcePath()), '-x', 'objective-c', '-', '-o', probe], { input: nativeProbe, encoding: 'utf8' });
  assert.equal(compile.status, 0, compile.stderr);
  const result = await exec(probe, [env.HOME], { timeout: 20000 });
  assert.match(result.stdout, /focus and geometry OK/);
});

const nativeProbe = `
#define main helper_main
#import "float.m"
#undef main
#define CHECK(condition) do { if (!(condition)) { fprintf(stderr, "failed: %s at %d\\n", #condition, __LINE__); exit(1); } } while (0)

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    NSRect primary = NSMakeRect(0, 25, 1200, 750), secondary = NSMakeRect(-950, 80, 950, 600);
    NSArray *screens = @[[NSValue valueWithRect:primary], [NSValue valueWithRect:secondary]];
    NSRect compact = NSMakeRect(-843, 227, 360, 88);
    CHECK(NSEqualRects(recoverFrame(compact, screens), compact));
    CHECK(NSContainsRect(primary, recoverFrame(compact, @[screens[0]])));
    CHECK(NSContainsRect(secondary, recoverFrame(NSMakeRect(-980, 25, 400, 560), screens)));
    CHECK(NSContainsRect(primary, recoverFrame(NSMakeRect(990, 400, 900, 1500), screens)));

    NSApplication *app = [NSApplication sharedApplication];
    [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
    QuotaController *c = [QuotaController new];
    app.delegate = c;
    c.address = @"about:blank";
    c.stateDir = [NSString stringWithUTF8String:argv[1]];
    NSRect visible = NSScreen.mainScreen.visibleFrame;
    CHECK(!NSIsEmptyRect(visible));
    NSRect saved = NSMakeRect(NSMinX(visible) + 37, NSMinY(visible) + 17, 360, 88);
    NSDictionary *record = @{@"x": @(saved.origin.x), @"y": @(saved.origin.y), @"width": @360, @"height": @88};
    [[NSJSONSerialization dataWithJSONObject:record options:0 error:NULL] writeToFile:c.framePath atomically:YES];
    CHECK(NSEqualRects(c.savedFrame, saved));
    [c start];
    CHECK(NSEqualRects(c.panel.frame, saved));
    __block int stage = 0, ticks = 0;
    __block CGFloat bodyY = 0;
    [NSTimer scheduledTimerWithTimeInterval:0.05 repeats:YES block:^(NSTimer *timer) {
      CHECK(++ticks < 240);
      if (c.web.loading) return;
      BOOL foreground = NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier == getpid();
      if (foreground) fprintf(stderr, "unexpected activation at stage %d\\n", stage);
      CHECK(!foreground);
      NSString *message = nil;
      switch (stage) {
        case 0:
          CHECK(!c.panel.canBecomeKeyWindow && !c.panel.isKeyWindow);
          message = @"{op:'fit',height:96}"; break;
        case 1:
          if (c.panel.frame.size.height != 96) return;
          CHECK(!c.panel.canBecomeKeyWindow && !c.panel.isKeyWindow);
          message = @"{op:'settings',open:true}"; break;
        case 2:
          if (!c.panel.isKeyWindow) return;
          CHECK(c.panel.canBecomeKeyWindow);
          message = @"{op:'fit',height:500}"; break;
        case 3:
          if (c.panel.frame.size.height != 500) return;
          CHECK(NSContainsRect(visible, c.panel.frame));
          message = @"{op:'settings',open:false}"; break;
        case 4:
          if (c.panel.settingsOpen) return;
          CHECK(!c.panel.canBecomeKeyWindow && !c.panel.isKeyWindow);
          CHECK(c.panel.frame.size.height == 96 && NSMaxY(c.panel.frame) == NSMaxY(saved));
          CHECK(NSEqualRects(c.savedFrame, c.panel.frame));
          message = @"{op:'settings',open:true}"; break;
        case 5:
          if (!c.panel.isKeyWindow) return;
          message = @"{op:'reload'}"; break;
        case 6:
          if (c.panel.settingsOpen) return;
          CHECK(!c.panel.canBecomeKeyWindow && !c.panel.isKeyWindow);
          bodyY = NSMinY(c.panel.frame);
          message = @"{op:'fit',height:140,width:340,titleVisible:true,style:'glass'}"; break;
        case 7:
          if (c.panel.frame.size.height != 140) return;
          CHECK(c.panel.frame.size.width == 340 && NSMinY(c.panel.frame) == bodyY);
          CHECK(c.glass.hidden == NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency);
          message = @"{op:'fit',height:54,width:300,titleVisible:false,style:'compact'}"; break;
        case 8:
          if (c.panel.frame.size.height != 54) return;
          CHECK(c.panel.frame.size.width == 300 && NSMinY(c.panel.frame) == bodyY);
          CHECK(c.glass.hidden && !c.panel.isKeyWindow);
          [c.web evaluateJavaScript:@"window.addEventListener('native-pointer', e => window.nativePointerSeen = typeof e.detail.inside === 'boolean'); true" completionHandler:nil];
          stage = 9;
          return;
        case 9:
          [c.web evaluateJavaScript:@"window.nativePointerSeen === true" completionHandler:^(id value, NSError *error) {
            CHECK(!error);
            if ([value boolValue]) { puts("focus and geometry OK; native pointer events OK"); exit(0); }
          }];
          return;
      }
      stage++;
      [c.web evaluateJavaScript:[@"window.webkit.messageHandlers.frame.postMessage" stringByAppendingFormat:@"(%@); true", message]
          completionHandler:^(id result, NSError *error) { if (error) NSLog(@"stage %d: %@", stage, error); CHECK(!error); }];
    }];
    [app run];
  }
  return 0;
}
`;


test('a panel belongs to the service that opened it', (t) => {
  const env = sandbox(t);
  mkdirSync(stateDir(env), { recursive: true });
  const mine = 'http://127.0.0.1:3483/';
  const other = 'http://127.0.0.1:3999/';
  writeFileSync(join(stateDir(env), 'float.owner'), mine);
  assert.equal(ownedBy(mine, env), true);
  assert.equal(ownedBy('http://127.0.0.1:3483', env), true, 'a trailing slash does not matter');
  assert.equal(ownedBy(other, env), false, 'another service must not close this window');
});
