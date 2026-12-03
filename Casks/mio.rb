cask "mio" do
  version "1.4.214"
  sha256 "62a858cc52dbeea636688354c667ad139a07d4b191f52d34ed3c26309d8664e3"

  url "https://github.com/arookieofc/mio/releases/download/v#{version}/Mio_#{version}_aarch64.dmg"
  name "Mio"
  desc "IDE for orchestrating AI coding agents across terminals and worktrees"
  homepage "https://github.com/arookieofc/mio"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on arch: :arm64
  depends_on macos: :ventura

  app "Mio.app"

  zap trash: [
    "~/.mio",
    "~/Library/Application Support/mio",
    "~/Library/Caches/com.arookieofc.mio",
    "~/Library/HTTPStorages/com.arookieofc.mio",
    "~/Library/Preferences/com.arookieofc.mio.plist",
    "~/Library/Saved Application State/com.arookieofc.mio.savedState",
  ]
end
