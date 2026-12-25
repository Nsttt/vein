// The branching vein of web/console/page/icon.svg, for the menu bar and for the icon of the app.
import AppKit

/// How the icon in the menu bar looks. The words beside it say the same, since a look alone tells nothing to somebody who cannot see it.
enum Look: String { case connected, attention, away }

struct VeinShape {
    private let strokes: [(path: NSBezierPath, width: CGFloat)]

    /// Reads the strokes of an SVG like ours: `path` elements with a `stroke-width` and only the commands M and C. Nil for any other.
    init?(svg: String) {
        var found: [(NSBezierPath, CGFloat)] = []
        for m in svg.matches(of: /<path stroke-width="([0-9.]+)" d="M([^"C]+)C([^"]+)"/) {
            let n = (m.2 + " " + m.3).split(whereSeparator: { $0 == " " || $0 == "," }).compactMap { Double($0) }
            guard let width = Double(m.1), n.count == 8 else { return nil }
            let at = { NSPoint(x: n[$0], y: n[$0 + 1]) }, p = NSBezierPath()
            p.move(to: at(0))
            p.curve(to: at(6), controlPoint1: at(2), controlPoint2: at(4))
            p.lineCapStyle = .round
            found.append((p, width))
        }
        guard !found.isEmpty, found.count == svg.matches(of: /<path/).count else { return nil }
        strokes = found
    }

    /// Draws it in the current context, whose units are those of the SVG: 32 by 32 with y going down.
    func draw(_ color: NSColor, thinner: CGFloat = 0) {
        color.setStroke()
        for s in strokes { s.path.lineWidth = s.width - thinner; s.path.stroke() }
    }

    /// For the menu bar, which colours it.
    func image(_ look: Look, side: CGFloat = 18) -> NSImage {
        let image = NSImage(size: NSSize(width: side, height: side), flipped: true) { _ in
            let c = NSGraphicsContext.current!
            c.cgContext.scaleBy(x: side / 32, y: side / 32)
            // In a layer, so that what is cut out is cut out of the shape and not of what is behind it.
            c.cgContext.beginTransparencyLayer(auxiliaryInfo: nil)
            defer { c.cgContext.endTransparencyLayer() }
            draw(.black)
            let clear = { (f: () -> Void) in c.compositingOperation = .clear; f(); c.compositingOperation = .sourceOver }
            switch look {
            case .connected: break
            case .attention:
                clear { NSBezierPath(ovalIn: NSRect(x: 18.6, y: 18.6, width: 14, height: 14)).fill() }
                NSColor.black.setFill()
                NSBezierPath(ovalIn: NSRect(x: 21, y: 21, width: 9.2, height: 9.2)).fill()
            case .away:
                // Hollow: only the wall of the vein is there.
                clear { draw(.black, thinner: 3.4) }
            }
            return true
        }
        image.isTemplate = true
        return image
    }
}
