import { Toast as T } from '@base-ui/react/toast'
import { X } from 'lucide-react'
import { onNotice } from '../model/store'
import { Button, IconButton } from './Button'

const manager = T.createToastManager()
onNotice((text, undo) => {
  const id: string = manager.add({
    description: text,
    timeout: undo ? 9000 : 6000,
    actionProps: undo && { children: 'Undo', onClick: () => { undo(); manager.close(id) } },
  })
})
function Items() {
  const { toasts } = T.useToastManager()
  return toasts.map((t) => (
    <T.Root key={t.id} toast={t} aria-label="Message" className="pop flex items-center gap-2 rounded-card border border-line bg-float py-2 pr-2 pl-4 shadow-overlay data-[limited]:hidden">
      <T.Description className="flex-1 text-base" />
      {t.actionProps && <T.Action render={<Button size="sm" />} />}
      <T.Close render={<IconButton label="Dismiss" icon={X} />} />
    </T.Root>
  ))
}
/** `raise` keeps messages clear of whatever is fixed at the bottom of the page. */
export const Toasts = ({ raise }: { raise: string }) => (
  <T.Provider toastManager={manager} limit={3}>
    <T.Portal>
      <T.Viewport className={`fixed right-4 z-50 flex w-[min(calc(100vw-32px),380px)] flex-col gap-2 transition-[bottom] duration-150 ${raise}`}><Items /></T.Viewport>
    </T.Portal>
  </T.Provider>
)
