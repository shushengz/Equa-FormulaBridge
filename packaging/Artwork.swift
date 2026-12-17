import AppKit

// Usage: artwork <output folder> [version]
let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let version = CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : ""
func color(_ n: Int, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((n >> 16) & 255)/255, green: CGFloat((n >> 8) & 255)/255,
            blue: CGFloat(n & 255)/255, alpha: alpha)
}
func render(_ name: String, _ width: Int, _ height: Int, _ scale: CGFloat, _ draw: () -> Void) throws {
    let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(CGFloat(width)*scale),
        pixelsHigh:Int(CGFloat(height)*scale),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,
        isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep:rep)!
    NSGraphicsContext.current = ctx
    ctx.cgContext.scaleBy(x:scale,y:scale)
    draw()
    ctx.flushGraphics()
    NSGraphicsContext.restoreGraphicsState()
    rep.size = NSSize(width:width,height:height)
    try rep.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(name))
}
func drawIcon(){
    let tile = NSBezierPath(roundedRect:NSRect(x:100,y:100,width:824,height:824),xRadius:188,yRadius:188)
    NSGraphicsContext.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowColor = color(0x3d1d0e,0.28)
    shadow.shadowBlurRadius = 30
    shadow.shadowOffset = NSSize(width:0,height:-15)
    shadow.set()
    color(0xc15f3c).setFill()
    tile.fill()
    NSGraphicsContext.restoreGraphicsState()
    // Clay orange, lighter at the top left.
    NSGradient(colors:[color(0xc15f3c),color(0xd97757),color(0xe5906f)])!.draw(in:tile,angle:68)
    NSGradient(colors:[color(0xffffff,0),color(0xffffff,0.16)])!.draw(in:tile,angle:90)
    color(0xffffff,0.25).setStroke()
    tile.lineWidth = 4
    tile.stroke()
    let curve = NSBezierPath()
    curve.move(to:NSPoint(x:335,y:276))
    curve.curve(to:NSPoint(x:454,y:503),controlPoint1:NSPoint(x:414,y:275),controlPoint2:NSPoint(x:425,y:375))
    curve.curve(to:NSPoint(x:684,y:800),controlPoint1:NSPoint(x:498,y:709),controlPoint2:NSPoint(x:561,y:800))
    curve.curve(to:NSPoint(x:777,y:719),controlPoint1:NSPoint(x:748,y:800),controlPoint2:NSPoint(x:777,y:757))
    curve.curve(to:NSPoint(x:681,y:718),controlPoint1:NSPoint(x:777,y:651),controlPoint2:NSPoint(x:681,y:650))
    curve.curve(to:NSPoint(x:635,y:731),controlPoint1:NSPoint(x:681,y:747),controlPoint2:NSPoint(x:669,y:759))
    curve.curve(to:NSPoint(x:555,y:501),controlPoint1:NSPoint(x:594,y:698),controlPoint2:NSPoint(x:574,y:590))
    curve.curve(to:NSPoint(x:333,y:224),controlPoint1:NSPoint(x:509,y:278),controlPoint2:NSPoint(x:444,y:224))
    curve.curve(to:NSPoint(x:237,y:303),controlPoint1:NSPoint(x:270,y:224),controlPoint2:NSPoint(x:237,y:258))
    curve.curve(to:NSPoint(x:333,y:304),controlPoint1:NSPoint(x:237,y:369),controlPoint2:NSPoint(x:333,y:369))
    curve.curve(to:NSPoint(x:335,y:276),controlPoint1:NSPoint(x:333,y:292),controlPoint2:NSPoint(x:321,y:276))
    curve.close()
    NSColor.white.setFill()
    curve.fill()
    let bar = NSBezierPath(roundedRect:NSRect(x:323,y:496,width:351,height:57),xRadius:28.5,yRadius:28.5)
    bar.fill()
    color(0xffe3a3).setFill()
    NSBezierPath(ovalIn:NSRect(x:704,y:485,width:79,height:79)).fill()
}

func title(_ string:String, _ y:CGFloat, _ size:CGFloat, _ weight:NSFont.Weight, _ tint:Int){
    let text = NSAttributedString(string:string,attributes:[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:color(tint)])
    text.draw(at:NSPoint(x:round(320-text.size().width/2),y:y))
}
func drawBackground(){
    NSGradient(starting:color(0xf3efe6),ending:color(0xfaf9f5))!.draw(in:NSRect(x:0,y:0,width:640,height:388),angle:90)
    for col in 0..<32 {
        for row in 0..<19 where col<4 || col>27 {
            color(0xd97757,0.16).setFill()
            NSBezierPath(ovalIn:NSRect(x:col*20+9,y:row*20+13,width:2,height:2)).fill()
        }
    }
    title("安装易式 Equa",314,25,.bold,0x1f1e1d)
    title("将左侧的「易式」拖到右侧的「应用程序」文件夹",277,14,.regular,0x6b675f)
    let path = NSBezierPath()
    path.move(to:NSPoint(x:284,y:181))
    path.line(to:NSPoint(x:356,y:181))
    path.move(to:NSPoint(x:337,y:200))
    path.line(to:NSPoint(x:356,y:181))
    path.line(to:NSPoint(x:337,y:162))
    path.lineCapStyle = .round
    path.lineJoinStyle = .round
    path.lineWidth = 5
    color(0xd97757).setStroke()
    path.stroke()
    title("易式 Equa \(version)   ·   Apple 芯片   ·   macOS 13 或更高版本",26,12,.medium,0x6b675f)
}
try FileManager.default.createDirectory(at:folder.appendingPathComponent("AppIcon.iconset"),withIntermediateDirectories:true)
for n in [16,32,128,256,512] {
    for k in [1,2] {
        let suffix = k == 1 ? "" : "@2x"
        try render("AppIcon.iconset/icon_\(n)x\(n)\(suffix).png",1024,1024,CGFloat(n*k)/1024,drawIcon)
    }
}
try render("Install.png",640,388,1,drawBackground)
try render("Install@2x.png",640,388,2,drawBackground)
