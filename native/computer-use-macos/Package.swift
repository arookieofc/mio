// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "MioComputerUseMacOS",
    platforms: [
        // Keep equal to MACOS_DEPLOYMENT_TARGET, the helper's LSMinimumSystemVersion (#20418).
        .macOS("13.4")
    ],
    products: [
        .library(
            name: "MioComputerUseMacOSCore",
            targets: ["MioComputerUseMacOSCore"]
        ),
        .executable(
            name: "mio-computer-use-macos",
            targets: ["MioComputerUseMacOS"]
        )
    ],
    targets: [
        .target(
            name: "MioComputerUseMacOSCore",
            path: "Sources/MioComputerUseMacOSCore"
        ),
        .executableTarget(
            name: "MioComputerUseMacOS",
            dependencies: ["MioComputerUseMacOSCore"],
            path: "Sources/MioComputerUseMacOS"
        ),
        .testTarget(
            name: "MioComputerUseMacOSTests",
            dependencies: ["MioComputerUseMacOSCore"],
            path: "Tests/MioComputerUseMacOSTests"
        )
    ]
)
