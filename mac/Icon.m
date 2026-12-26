// Build-time vector artwork. Render at the native resolution of every icon slot.
#import <Cocoa/Cocoa.h>

static NSColor *color(unsigned c) {
    return [NSColor colorWithSRGBRed:(c>>16)/255.0 green:((c>>8)&255)/255.0 blue:(c&255)/255.0 alpha:1];
}
static NSBezierPath *roundRect(float x, float y, float w, float h, float r) {
    return [NSBezierPath bezierPathWithRoundedRect:NSMakeRect(x,y,w,h) xRadius:r yRadius:r];
}
static void paint(NSBezierPath *shape, unsigned fill) {
    [color(fill) setFill];
    [shape fill];
}
static void gradient(NSBezierPath *path, unsigned a, unsigned b) {
    NSGradient *g = [[NSGradient alloc] initWithStartingColor:color(a) endingColor:color(b)];
    [g drawInBezierPath:path angle:90];
}
static NSBezierPath *linework(const float *points, size_t count) {
    NSBezierPath *path = [NSBezierPath bezierPath];
    [path moveToPoint:NSMakePoint(points[0],points[1])];
    for(size_t i=2;i<count;i+=2) [path lineToPoint:NSMakePoint(points[i],points[i+1])];
    return path;
}
#define PATH(...) linework((float[]){__VA_ARGS__}, sizeof((float[]){__VA_ARGS__})/sizeof(float))
static void stroke(NSBezierPath *path, unsigned col, float width) {
    path.lineWidth = width;
    path.lineCapStyle = NSLineCapStyleRound;
    path.lineJoinStyle = NSLineJoinStyleRound;
    [color(col) setStroke];
    [path stroke];
}
static void render(int size, NSString *output) {
    NSBitmapImageRep *bitmap = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:size
        pixelsHigh:size bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO
        colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
    [NSGraphicsContext saveGraphicsState];
    [NSGraphicsContext setCurrentContext:[NSGraphicsContext graphicsContextWithBitmapImageRep:bitmap]];
    NSAffineTransform *t = [NSAffineTransform transform];
    [t translateXBy:0 yBy:size];
    [t scaleXBy:size/1024.0 yBy:-size/1024.0];
    [t concat];
    unsigned dark = 0x111a1f, yellow=0xffbd22, light=0xffdb68, orange=0xed8907;
    NSBezierPath *base = roundRect(100,100,824,824,187);
    gradient(base,0x344149,0x0a1115);
    stroke(base,0x414b51,4);
    // Running gear and sprockets
    gradient(roundRect(390,664,422,103,51),yellow,orange);
    paint(roundRect(413,685,376,61,31),dark);
    for (int i=0;i<5;i++) paint(roundRect(424+i*81,695,41,41,21),yellow);
    paint(roundRect(534,623,151,38,12),orange);
    // Cab, window and counterweight
    gradient(PATH(537,591,554,413,696,413,735,589,537,591),light,yellow);
    gradient(PATH(577,545,584,443,669,443,691,545),0x10202a,0x36454e);
    stroke(PATH(553,409,696,409),yellow,25);
    gradient(roundRect(713,518,109,107,22),light,yellow);
    gradient(roundRect(457,562,365,73,24),yellow,orange);
    paint(roundRect(739,547,57,15,7),dark);
    // Rams, boom, stick
    stroke(PATH(427,514,345,329,247,523),light,18);
    stroke(PATH(444,560,395,447),orange,37);
    NSBezierPath *boom = PATH(490,584,348,275,247,541);
    stroke(boom,dark,96);
    stroke(boom,orange,75);
    stroke(boom,yellow,62);
    stroke(PATH(477,516,348,258,277,446),light,10);
    // Cutting edge and teeth
    NSBezierPath *bucket=PATH(222,534,326,605,387,642,379,666,354,675,331,708,285,733);
    [bucket curveToPoint:NSMakePoint(197,632) controlPoint1:NSMakePoint(222,754)
           controlPoint2:NSMakePoint(174,697)];
    [bucket closePath];
    gradient(bucket,light,orange);
    stroke(PATH(282,604,364,655,386,643),light,24);
    if(size>20) {
        for(NSValue *v in @[[NSValue valueWithPoint:NSMakePoint(348,275)],
                            [NSValue valueWithPoint:NSMakePoint(493,581)],
                            [NSValue valueWithPoint:NSMakePoint(240,570)]]) {
            NSPoint p = v.pointValue;
            paint(roundRect(p.x-20,p.y-20,40,40,20),dark);
            paint(roundRect(p.x-8,p.y-8,16,16,8),light);
        }
    }
    [NSGraphicsContext restoreGraphicsState];
    NSData *data = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    if (![data writeToFile:output atomically:YES]) exit(1);
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if(argc!=2) return 2;
        for(int n=16;n<=512;n*=2) {
            if(n==64) continue;
            for(int s=1;s<=2;s++) {
                NSString *path = [NSString stringWithFormat:@"%s/icon_%dx%d%@.png",argv[1],n,n,s==2?@"@2x":@""];
                render(n*s,path);
            }
        }
    }
}
