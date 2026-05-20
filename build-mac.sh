#!/bin/bash
# Build Baseular for macOS (run this on your Mac Studio)

set -e

echo "Building Baseular for macOS..."

# Install dependencies if needed
if ! command -v cargo &> /dev/null; then
    echo "Installing Rust..."
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source "$HOME/.cargo/env"
fi

# Ensure target is installed
rustup target add aarch64-apple-darwin

# Install Node deps
cd "$(dirname "$0")"
npm install

# Build Tauri app for macOS
npm run tauri build -- --target aarch64-apple-darwin

echo "Build complete!"
echo "App bundle: src-tauri/target/aarch64-apple-darwin/release/bundle/macos/Baseular.app"
echo "DMG: src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/Baseular_*.dmg"
