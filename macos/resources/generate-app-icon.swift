#!/usr/bin/env swift
import AppKit
import Foundation
import SwiftUI

/// Feature Hub icon — classic macOS .icns grid:
///   canvas 1024, art 824×824 centered (100px margin), r=185.4 continuous.

enum MacIconGrid {
    static let canvas: CGFloat = 1024
    static let art: CGFloat = 824
    static let margin: CGFloat = (canvas - art) / 2  // 100
    static let cornerRadius: CGFloat = 185.4         // ≈ art * 0.224757
}

struct HubIconView: View {
    private let art = MacIconGrid.art
    private let radius = MacIconGrid.cornerRadius

    var body: some View {
        ZStack {
            Color.clear

            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [
                            Color(red: 0x1A / 255, green: 0x1A / 255, blue: 0x1C / 255),
                            Color(red: 0x0A / 255, green: 0x0A / 255, blue: 0x0A / 255),
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
                .overlay {
                    RadialGradient(
                        colors: [
                            Color.white.opacity(0.07),
                            Color.white.opacity(0),
                        ],
                        center: UnitPoint(x: 0.42, y: 0.38),
                        startRadius: 0,
                        endRadius: art * 0.72
                    )
                    .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
                }
                .frame(width: art, height: art)

            Canvas { ctx, size in
                let cx = size.width / 2
                let cy = size.height / 2
                let t = size.width

                // Fuller mark (keep 824 grid): heavier hub/arms/nodes, slightly tighter span
                let hubRadius = t * 0.107   // ×1.30
                let armWidth = t * 0.039    // ×1.50
                let nodeDist = t * 0.213    // ×0.92
                let cardW = t * 0.228       // ×1.25
                let cardH = t * 0.084       // ×1.25

                let mark = Color(red: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF5 / 255)
                let markDim = Color(red: 0xD8 / 255, green: 0xD8 / 255, blue: 0xDC / 255)
                let deep = Color(red: 0x0A / 255, green: 0x0A / 255, blue: 0x0A / 255)

                func pt(_ angleDeg: CGFloat, _ distance: CGFloat) -> CGPoint {
                    let rad = angleDeg * .pi / 180
                    return CGPoint(
                        x: cx + cos(rad) * distance,
                        y: cy - sin(rad) * distance
                    )
                }

                let nodes: [(CGFloat, CGFloat, CGFloat)] = [
                    (90, cardW * 1.06, cardH),
                    (210, cardW, cardH),
                    (330, cardW, cardH),
                ]

                // Solid ribs (round caps) — more ink than thin strokes
                var arm = Path()
                for (angle, _, _) in nodes {
                    arm.move(to: pt(angle, hubRadius * 0.75))
                    arm.addLine(to: pt(angle, nodeDist))
                }
                ctx.stroke(
                    arm,
                    with: .color(markDim),
                    style: StrokeStyle(lineWidth: armWidth, lineCap: .round, lineJoin: .round)
                )

                // Capsules rotate with arms: long axis perpendicular to radius (crossbar)
                for (angle, w, h) in nodes {
                    let p = pt(angle, nodeDist)
                    ctx.drawLayer { layer in
                        layer.translateBy(x: p.x, y: p.y)
                        // Unrotated pill is horizontal; at angle 90° (up) keep horizontal → rot = 90 - angle
                        layer.rotate(by: .degrees(90 - angle))
                        let rect = CGRect(x: -w / 2, y: -h / 2, width: w, height: h)
                        layer.fill(
                            Path(roundedRect: rect, cornerRadius: h * 0.42),
                            with: .color(mark)
                        )
                    }
                }

                let hubRect = CGRect(
                    x: cx - hubRadius, y: cy - hubRadius,
                    width: hubRadius * 2, height: hubRadius * 2
                )
                ctx.fill(Path(ellipseIn: hubRect), with: .color(mark))

                // Soft ring (volume cue, not wireframe)
                let ringOuter = hubRadius * 1.18
                let ringInner = hubRadius * 1.04
                let ringMid = (ringOuter + ringInner) / 2
                let ringRect = CGRect(
                    x: cx - ringMid, y: cy - ringMid,
                    width: ringMid * 2, height: ringMid * 2
                )
                ctx.stroke(
                    Path(ellipseIn: ringRect),
                    with: .color(markDim),
                    style: StrokeStyle(lineWidth: max(ringOuter - ringInner, t * 0.01))
                )

                let kernel = hubRadius * 0.28
                let kRect = CGRect(
                    x: cx - kernel, y: cy - kernel,
                    width: kernel * 2, height: kernel * 2
                )
                ctx.fill(Path(ellipseIn: kRect), with: .color(deep))
            }
            .frame(width: art, height: art)
        }
        .frame(width: MacIconGrid.canvas, height: MacIconGrid.canvas)
        .background(Color.clear)
    }
}

let outDir = URL(fileURLWithPath: CommandLine.arguments.count > 1
    ? CommandLine.arguments[1]
    : FileManager.default.currentDirectoryPath)

_ = NSApplication.shared

let px = Int(MacIconGrid.canvas)
let hosting = NSHostingView(
    rootView: HubIconView()
        .frame(width: MacIconGrid.canvas, height: MacIconGrid.canvas)
)
hosting.frame = NSRect(x: 0, y: 0, width: MacIconGrid.canvas, height: MacIconGrid.canvas)
hosting.wantsLayer = true
hosting.layer?.contentsScale = 1.0
hosting.layer?.backgroundColor = NSColor.clear.cgColor
hosting.layoutSubtreeIfNeeded()

// Force 1× raster (avoid Retina 2048×2048 masters)
guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: px,
    pixelsHigh: px,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
) else {
    fputs("failed to create 1024 bitmap\n", stderr)
    exit(1)
}
rep.size = NSSize(width: MacIconGrid.canvas, height: MacIconGrid.canvas)

NSGraphicsContext.saveGraphicsState()
guard let gctx = NSGraphicsContext(bitmapImageRep: rep) else {
    fputs("failed to create graphics context\n", stderr)
    exit(1)
}
NSGraphicsContext.current = gctx
gctx.cgContext.clear(CGRect(x: 0, y: 0, width: MacIconGrid.canvas, height: MacIconGrid.canvas))
hosting.cacheDisplay(in: hosting.bounds, to: rep)
NSGraphicsContext.restoreGraphicsState()

guard let png = rep.representation(using: .png, properties: [:]) else {
    fputs("failed to encode PNG\n", stderr)
    exit(1)
}

let pngURL = outDir.appendingPathComponent("AppIcon-1024.png")
try png.write(to: pngURL)
fputs(
    "Wrote \(pngURL.path) (art=\(Int(MacIconGrid.art)) margin=\(Int(MacIconGrid.margin)) r=\(MacIconGrid.cornerRadius) continuous)\n",
    stderr
)
