// Entry point: `npm start` -> http://localhost:5000
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 5000;
const { server } = createApp();

server.listen(PORT, () => {
  console.log(`EventSphere running at http://localhost:${PORT}`);
  console.log('API base: /api  |  Frontend served from /frontend');
});
