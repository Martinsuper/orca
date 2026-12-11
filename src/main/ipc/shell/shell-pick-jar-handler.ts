import { BrowserWindow } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { showSingleFlightOpenDialog } from '../dialogs/single-flight-open-dialog'

// Why: lets the user pick a local plantuml.jar for markdown PlantUML rendering;
// filtering to .jar keeps the picker focused on the expected artifact.
export function registerShellPickJarFileHandler(ipc: IpcHandleRegistrar): void {
  ipc.handle('shell:pickJarFile', async (event): Promise<string | null> => {
    const result = await showSingleFlightOpenDialog(
      { properties: ['openFile'], filters: [{ name: 'JAR', extensions: ['jar'] }] },
      BrowserWindow.fromWebContents(event.sender)
    )
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
}
