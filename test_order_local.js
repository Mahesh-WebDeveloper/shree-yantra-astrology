const http = require('http');
const req = http.request('http://localhost:4000/api/create-order', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
}, (res) => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => console.log('STATUS:', res.statusCode, 'DATA:', d));
});
req.write(JSON.stringify({ amount: 100 }));
req.end();
