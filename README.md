# Krunker Editor++ (A high performance editor for [Krunker](https://krunker.io/))
**An open source replacement for the poorly optimized official Krunker Editor!** 

The aim of this project is to make a better alternative to the current editor, using modern [three.js](https://github.com/mrdoob/three.js) API to increase performance and open up map-making for more users.

## Contributing
Pull requests are open to anyone. If you've got a fix, feature, or performance improvement, feel free to open a PR. 
For bigger changes, consider opening an issue first.

Getting a dev build running is very simple:

1. Clone the repository:
   ```sh
    git clone https://github.com/zangixd/krunker-editor-pp.git
    cd krunker-editor-pp
   ```
2. Install dependencies:
   ```sh
   pnpm install
   ```
3. Start the dev server (browser):
   ```sh
   pnpm dev
   ```
   Then open the URL Vite prints (usually http://localhost:5173).

There is currently no release-ready build.

## Goals for the project
- Proper client/webhosting
- UI
- Better settings handling
- General ports of Krunker's official editor features
- More I'm probably forgetting (Please make a PR if you have anything worth adding).