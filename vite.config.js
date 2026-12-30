// While developing, "Gửi đơn" posts to /don and the order is printed in this terminal.
const devOrders = {
  name: 'dev-orders',
  configureServer(server) { // no arrow function: Vite would run its return value as a late hook
    server.middlewares.use('/don', (req, res) => {
      let body = ''
      req.on('data', c => (body += c)).on('end', () => {
        console.log('\n--- ĐƠN THỬ ---\n' + [...new URLSearchParams(body)].map(([k, v]) => k + ': ' + v).join('\n'))
        res.setHeader('Content-Type', 'application/json'); res.end('{"ok":true}')
      })
    })
  },
}
export default { base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 }, plugins: [devOrders] }
