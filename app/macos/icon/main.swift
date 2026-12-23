// Draws the icon of the app from icon.svg as an .iconset for iconutil: icon ICON.SVG OUT.iconset
import AppKit

let svg = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
guard let shape = VeinShape(svg: svg) else { fatalError("icon.svg has something in it that Icon.swift cannot draw") }
for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let side = points * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8, samplesPerPixel: 4,
                                      hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let c = NSGraphicsContext.current!.cgContext
        // The grid of Apple for icons is 1024 wide, with a tile of 824 in it.
        c.scaleBy(x: CGFloat(side) / 1024, y: CGFloat(side) / 1024)
        let tile = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 185, yRadius: 185)
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -10 * side / 1024), blur: CGFloat(20 * side) / 1024, color: NSColor.black.withAlphaComponent(0.3).cgColor)
        NSColor.white.setFill()
        tile.fill()
        c.restoreGState()
        NSGradient(starting: NSColor(white: 1, alpha: 1), ending: NSColor(white: 0.92, alpha: 1))!.draw(in: tile, angle: -90)
        c.translateBy(x: 512 - 17.2 * 17.5, y: 512 + 17.2 * 17.5)
        c.scaleBy(x: 17.5, y: -17.5)
        shape.draw(NSColor(red: 0xe8 / 255, green: 0x32 / 255, blue: 0x4c / 255, alpha: 1))
        let name = "icon_\(points)x\(points)\(scale == 2 ? "@2x" : "").png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[2]).appendingPathComponent(name))
    }
}
