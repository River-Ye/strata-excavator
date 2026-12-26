// STRATA offline launcher. The browser always sees the same origin for IndexedDB.
#import <Cocoa/Cocoa.h>
#import <arpa/inet.h>
#import <fcntl.h>
#import <sys/socket.h>
#import <unistd.h>

enum { kPort = 47835 };
static NSString * const kGame = @"STRATA 挖土機模擬器";
static NSString *authority(void) { return [NSString stringWithFormat:@"127.0.0.1:%d",kPort]; }
static NSURL *gameURL(void) {
    return [NSURL URLWithString:[NSString stringWithFormat:@"http://%@/",authority()]];
}

typedef NSDictionary<NSString *,NSData *> Site;
static Site *loadSite(NSURL *directory) {
    // Requests can only look up existing regular bundle entries, never arbitrary paths.
    NSFileManager *fm = NSFileManager.defaultManager;
    NSArray *keys = @[NSURLIsRegularFileKey,NSURLIsSymbolicLinkKey];
    NSDirectoryEnumerator *files = [fm enumeratorAtURL:directory includingPropertiesForKeys:keys
        options:NSDirectoryEnumerationSkipsHiddenFiles errorHandler:nil];
    NSString *base = [directory.path stringByAppendingString:@"/"];
    NSMutableDictionary *site = [NSMutableDictionary dictionary];
    for(NSURL *file in files) {
        NSDictionary *meta = [file resourceValuesForKeys:keys error:NULL];
        if(!meta || [meta[NSURLIsSymbolicLinkKey] boolValue] || ![file.path hasPrefix:base]) return nil;
        if(![meta[NSURLIsRegularFileKey] boolValue]) continue;
        NSData *contents = [NSData dataWithContentsOfURL:file options:NSDataReadingMappedIfSafe error:NULL];
        if(!contents) return nil;
        site[[file.path substringFromIndex:base.length-1]] = contents;
    }
    if(![site[@"/index.html"] length]) return nil;
    site[@"/"] = site[@"/index.html"];
    return [site copy];
}

static NSString *contentType(NSString *path) {
    static NSDictionary *types;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        types = @{@"html":@"text/html; charset=utf-8", @"js":@"text/javascript; charset=utf-8",
            @"mjs":@"text/javascript; charset=utf-8", @"css":@"text/css; charset=utf-8",
            @"json":@"application/json", @"webmanifest":@"application/manifest+json",
            @"txt":@"text/plain; charset=utf-8", @"png":@"image/png", @"svg":@"image/svg+xml",
            @"ico":@"image/x-icon", @"jpg":@"image/jpeg", @"jpeg":@"image/jpeg", @"avif":@"image/avif",
            @"webp":@"image/webp", @"gif":@"image/gif", @"woff2":@"font/woff2", @"woff":@"font/woff",
            @"ttf":@"font/ttf", @"otf":@"font/otf", @"glb":@"model/gltf-binary", @"gltf":@"model/gltf+json",
            @"mp3":@"audio/mpeg", @"ogg":@"audio/ogg", @"wav":@"audio/wav", @"m4a":@"audio/mp4",
            @"wasm":@"application/wasm", @"hdr":@"image/vnd.radiance"};
    });
    return types[[path isEqual:@"/"] ? @"html" : path.pathExtension.lowercaseString] ?: @"application/octet-stream";
}

static BOOL sendAll(int fd, NSData *data) {
    const uint8_t *bytes = data.bytes;
    size_t left = data.length;
    while(left) {
        ssize_t n = send(fd,bytes,left,0);
        if(n<0 && errno==EINTR) continue;
        if(n<=0) return NO;
        bytes+=n;
        left-=n;
    }
    return YES;
}
static void respond(int fd, NSString *status, NSString *type, NSData *body, BOOL head) {
    NSString *headers = [NSString stringWithFormat:
        @"HTTP/1.1 %@\r\nContent-Type: %@\r\nContent-Length: %lu\r\n"
        @"Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"
        @"Cross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY\r\n"
        @"Referrer-Policy: no-referrer\r\nConnection: close\r\n\r\n",
        status,type,(unsigned long)body.length];
    if(sendAll(fd,[headers dataUsingEncoding:NSASCIIStringEncoding]) && !head) sendAll(fd,body);
}
static void serve(int fd, Site *site) {
    int one = 1;
    struct timeval timeout = {5,0};
    setsockopt(fd,SOL_SOCKET,SO_NOSIGPIPE,&one,sizeof(one));
    setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,&timeout,sizeof(timeout));
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof(timeout));
    char buf[16385];
    size_t used = 0;
    while(used<sizeof(buf)-1) {
        ssize_t n = recv(fd,buf+used,sizeof(buf)-1-used,0);
        if(n<0 && errno==EINTR) continue;
        if(n<=0) return;
        used+=n;
        buf[used]=0;
        if(strstr(buf,"\r\n\r\n")) break;
    }
    char *end = strstr(buf,"\r\n\r\n");
    if(!end) return;
    *end=0;
    NSString *request = [NSString stringWithCString:buf encoding:NSISOLatin1StringEncoding];
    NSArray<NSString *> *headers = [request componentsSeparatedByString:@"\r\n"];
    NSArray<NSString *> *first = [headers.firstObject componentsSeparatedByString:@" "];
    if(first.count!=3 || ![first[1] hasPrefix:@"/"]) return;
    BOOL head = [first[0] isEqual:@"HEAD"];
    if(!head && ![first[0] isEqual:@"GET"]) {
        respond(fd,@"405 Method Not Allowed",@"text/plain",nil,YES); return;
    }
    int hosts = 0;
    for(NSString *line in headers) {
        if(![line.lowercaseString hasPrefix:@"host:"]) continue;
        NSString *host = [[line substringFromIndex:5] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
        if(![host isEqual:authority()]) { respond(fd,@"403 Forbidden",@"text/plain",nil,YES); return; }
        hosts++;
    }
    if(hosts!=1) { respond(fd,@"400 Bad Request",@"text/plain",nil,YES); return; }
    NSString *path = [[first[1] componentsSeparatedByString:@"?"].firstObject stringByRemovingPercentEncoding];
    NSData *data = path ? site[path] : nil;
    if(!data) { respond(fd,@"404 Not Found",@"text/plain",nil,YES); return; }
    respond(fd,@"200 OK",contentType(path),data,head);
}

static dispatch_source_t startServer(Site *site) {
    const int server = socket(AF_INET,SOCK_STREAM,0);
    if(server<0) return nil;
    int one=1;
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&one,sizeof(one));
    struct sockaddr_in sa = {.sin_len=sizeof(sa),.sin_family=AF_INET,.sin_port=htons(kPort),
        .sin_addr={.s_addr=htonl(INADDR_LOOPBACK)}};
    if(bind(server,(struct sockaddr *)&sa,sizeof(sa)) || listen(server,32) ||
       fcntl(server,F_SETFL,O_NONBLOCK)<0) {
        int reason=errno;
        close(server);
        errno=reason;
        return nil;
    }
    dispatch_queue_t queue = dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0);
    dispatch_source_t acceptSource = dispatch_source_create(DISPATCH_SOURCE_TYPE_READ,server,0,queue);
    dispatch_semaphore_t slots = dispatch_semaphore_create(24);
    dispatch_source_set_cancel_handler(acceptSource, ^{ close(server); });
    dispatch_source_set_event_handler(acceptSource, ^{
        for(int i=0;i<32;i++) {
            int client=accept(server,NULL,NULL);
            if(client<0) return;
            if(dispatch_semaphore_wait(slots,DISPATCH_TIME_NOW)!=0) { close(client); continue; }
            dispatch_async(queue, ^{
                @autoreleasepool {
                    if(fcntl(client,F_SETFL,0)==0) serve(client,site);
                    close(client);
                    dispatch_semaphore_signal(slots);
                }
            });
        }
    });
    dispatch_resume(acceptSource);
    return acceptSource;
}

static void alert(NSString *title, NSString *text) {
    NSAlert *a = [[NSAlert alloc] init];
    a.messageText=title; a.informativeText=text;
    [a addButtonWithTitle:@"好"];
    [a runModal];
}

@interface StrataLauncher : NSObject <NSApplicationDelegate>
@property(strong) NSWindow *window;
@property(strong) dispatch_source_t server;
@end

@implementation StrataLauncher
- (void)openGame:(id)sender {
    if(![NSWorkspace.sharedWorkspace openURL:gameURL()])
        alert(@"無法自動開啟瀏覽器", [@"請在瀏覽器輸入 " stringByAppendingString:gameURL().absoluteString]);
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSURL *dir = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"Site" isDirectory:YES];
    Site *site = loadSite(dir);
    if (!site) {
        alert(@"找不到完整的遊戲檔案",@"請重新解壓縮整個應用程式，再開啟遊戲。");
        [NSApp terminate:nil]; return;
    }
    self.server = startServer(site);
    if(!self.server) {
        NSString *detail = errno==EADDRINUSE ?
            @"本機連接埠 47835 正在使用中。請先關閉其他 STRATA 視窗或使用該連接埠的程式，再重新啟動。" :
            @"無法啟動本機網頁服務。請確認系統允許應用程式在本機開啟網頁。";
        alert(@"無法開啟遊戲", detail);
        [NSApp terminate:nil]; return;
    }
    NSMenu *menu = [NSMenu new];
    NSMenuItem *appItem = [NSMenuItem new];
    [menu addItem:appItem];
    NSMenu *appMenu = [NSMenu new];
    [appMenu addItemWithTitle:@"結束 STRATA" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu=appMenu;
    NSApp.mainMenu=menu;
    self.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,450,201)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.releasedWhenClosed=NO;
    self.window.title=kGame;
    NSView *view=self.window.contentView;
    NSImageView *icon = [NSImageView imageViewWithImage:NSApp.applicationIconImage];
    icon.frame=NSMakeRect(15,100,83,83);
    [view addSubview:icon];
    NSTextField *title = [NSTextField labelWithString:@"STRATA 已啟動"];
    title.font = [NSFont systemFontOfSize:20 weight:NSFontWeightSemibold];
    title.frame=NSMakeRect(111,143,311,28); [view addSubview:title];
    NSTextField *address = [NSTextField labelWithString:gameURL().absoluteString];
    address.font=[NSFont monospacedSystemFontOfSize:13 weight:NSFontWeightRegular];
    address.selectable=YES; address.textColor=NSColor.secondaryLabelColor;
    address.frame=NSMakeRect(111,114,317,24); [view addSubview:address];
    NSTextField *notice=[NSTextField labelWithString:@"遊戲只在這台 Mac 上執行。遊玩時請保持此視窗開啟。"];
    notice.frame=NSMakeRect(25,69,403,24); [view addSubview:notice];
    NSButton *quit=[NSButton buttonWithTitle:@"停止並結束" target:NSApp action:@selector(terminate:)];
    quit.frame=NSMakeRect(151,17,131,35); [view addSubview:quit];
    NSButton *launch=[NSButton buttonWithTitle:@"在瀏覽器中開啟" target:self action:@selector(openGame:)];
    launch.frame=NSMakeRect(282,17,149,35); launch.keyEquivalent=@"\r"; [view addSubview:launch];
    [self.window center];
    [self.window makeKeyAndOrderFront:nil];
    [self openGame:nil];
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)app { return YES; }
- (void)applicationWillTerminate:(NSNotification *)note {
    if(self.server) dispatch_source_cancel(self.server);
}
@end

int main(void) {
    @autoreleasepool {
        NSApplication *app=NSApplication.sharedApplication;
        StrataLauncher * __attribute__((objc_precise_lifetime)) delegate=[StrataLauncher new];
        app.delegate=delegate;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app run];
    }
    return 0;
}
