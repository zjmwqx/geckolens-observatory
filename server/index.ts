import 'dotenv/config';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 4104);
const server = createApp().listen(port, () =>
  console.info('GeckoLens Observatory listening on port ' + port)
);
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close();
  });
}
