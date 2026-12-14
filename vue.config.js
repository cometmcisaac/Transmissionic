const fs = require('fs')
const webpack = require('webpack')
const packageJson = fs.readFileSync('./package.json')
const version = JSON.parse(packageJson).version || 0
const NodePolyfillPlugin = require("node-polyfill-webpack-plugin")
const path = require('path')
module.exports = {
    transpileDependencies: ['@vue/reactivity'],
    productionSourceMap: false,
    configureWebpack: {
        resolve: {
            alias: {
                // Pure-JS SHA-1 fallback so parse-torrent works on insecure
                // HTTP origins (WebUI on a LAN IP) where crypto.subtle is
                // unavailable. See src/services/uint8-util-shim.ts
                'uint8-util$': path.resolve(__dirname, 'src/services/uint8-util-shim.ts')
            }
        },
        plugins: [
            new webpack.DefinePlugin({
                'process.env.PACKAGE_VERSION': '"' + version + '"'
            }),
            new NodePolyfillPlugin()
        ]
    }
}