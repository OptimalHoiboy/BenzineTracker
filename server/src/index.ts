// Entry point: create app, listen.
import { createApp } from './app.ts'
import { config } from './config.ts'

const { app } = await createApp()
app.listen(config.port, () => {
  console.log(`BenzineTracker API on :${config.port} (dev mode: ${config.devMode})`)
})
