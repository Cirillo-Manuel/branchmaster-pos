# Desktop App Downloads

## ⚠️ Important: GitHub Releases Hosting

Due to file size limitations (installers are ~200MB, exceeding Vercel's 100MB limit), desktop app installers are hosted on **GitHub Releases** instead of Vercel.

## Setup Instructions

### 1. Build the Installers

Build the desktop app installers:

```bash
# Windows
npm run electron:build:win

# macOS (requires macOS system)
npm run electron:build:mac

# Linux
npm run electron:build:linux
```

The installer files will be created in the `dist/` directory:
- `dist/branchmaster-pos Setup 0.1.0.exe` (Windows)
- `dist/BranchMaster-POS.dmg` (macOS)
- `dist/BranchMaster-POS.AppImage` (Linux)

### 2. Create GitHub Release

1. Go to your GitHub repository
2. Click "Releases" → "Create a new release"
3. Create a new tag (e.g., `v1.0.0`)
4. Upload the installer files from `dist/` directory
5. Publish the release

### 3. Configure Environment Variables

Add these to your `.env.local` file:

```env
NEXT_PUBLIC_GITHUB_REPO=yourusername/branchmaster-pos
NEXT_PUBLIC_APP_VERSION=v1.0.0
```

Replace:
- `yourusername` with your GitHub username
- `branchmaster-pos` with your repository name
- `v1.0.0` with your release tag version

### 4. Download URLs

After setup, downloads will automatically use GitHub Releases:
- Windows: `https://github.com/yourusername/branchmaster-pos/releases/download/v1.0.0/BranchMaster-POS-Setup.exe`
- macOS: `https://github.com/yourusername/branchmaster-pos/releases/download/v1.0.0/BranchMaster-POS.dmg`
- Linux: `https://github.com/yourusername/branchmaster-pos/releases/download/v1.0.0/BranchMaster-POS.AppImage`

## Local Testing

For local testing, you can copy files to this directory:
```bash
# Windows PowerShell
Copy-Item -Path "dist\branchmaster-pos Setup 0.1.0.exe" -Destination "public\downloads\BranchMaster-POS-Setup.exe" -Force
```

**Note**: The Electron app loads the web application from your Vercel deployment, so it requires an internet connection to function.

## Benefits of GitHub Releases

✅ No file size limits (up to 2GB per file)  
✅ Version management  
✅ Download statistics  
✅ Release notes and changelog  
✅ Stable download URLs  


