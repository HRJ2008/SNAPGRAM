const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleAuth } = require('./auth-server');

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname.startsWith('/api/auth/')) {
    try {
      if ((await handleAuth(req, res, pathname)) === false) {
        res.writeHead(404);
        res.end();
      }
    } catch {
      console.error('Authentication request failed.');
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: 'Authentication request failed.' }));
      } else {
        res.destroy();
      }
    }
    return;
  }
  const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/auth.html': ['auth.html', 'text/html; charset=utf-8'], '/auth.css': ['auth.css', 'text/css; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'], '/script.js': ['script.js', 'application/javascript; charset=utf-8'], '/app.js': ['app.js', 'application/javascript; charset=utf-8'], '/vendor/react.production.min.js': ['node_modules/react/umd/react.production.min.js', 'application/javascript; charset=utf-8'], '/vendor/react-dom.production.min.js': ['node_modules/react-dom/umd/react-dom.production.min.js', 'application/javascript; charset=utf-8'], '/hero-library.png': ['hero-library.png', 'image/png'] };
  const [name, type] = files[pathname] || files['/'];
  const file = path.join(__dirname, name);
  res.setHeader('Content-Type', type);
  fs.createReadStream(file).on('error', () => { res.statusCode = 404; res.end(); }).pipe(res);
}).listen(process.env.PORT || 3000, '0.0.0.0');
