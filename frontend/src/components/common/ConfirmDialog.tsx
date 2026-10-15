import { useCallback, useState, type ReactNode } from 'react'
import { Button, Modal } from '../../ui'

interface ConfirmOptions {
  /** Ask the question: "Delete this post?" */
  title: string
  /** What happens, in plain words. */
  body?: ReactNode
  /** Names the outcome: "Delete post". */
  confirmLabel: string
  /** Destructive actions use the danger button (default). */
  danger?: boolean
}

/**
 * Confirm a destructive action in a Modal instead of window.confirm().
 *
 *   const [confirm, confirmDialog] = useConfirm()
 *   onClick={() => confirm({ title: 'Delete this post?', confirmLabel: 'Delete post' }, () => deleteMut.mutate(id))}
 *   … render {confirmDialog} once in the page.
 */
export function useConfirm(): [(opts: ConfirmOptions, onConfirm: () => void) => void, ReactNode] {
  const [pending, setPending] = useState<{ opts: ConfirmOptions; onConfirm: () => void } | null>(null)
  const close = useCallback(() => setPending(null), [])
  const confirm = useCallback((opts: ConfirmOptions, onConfirm: () => void) => setPending({ opts, onConfirm }), [])

  const dialog = (
    <Modal
      open={!!pending}
      onClose={close}
      title={pending?.opts.title ?? ''}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button
            variant={pending?.opts.danger === false ? 'primary' : 'danger'}
            onClick={() => { pending?.onConfirm(); close() }}
          >
            {pending?.opts.confirmLabel}
          </Button>
        </>
      }
    >
      {pending?.opts.body ?? <p className="m-0">This can't be undone.</p>}
    </Modal>
  )
  return [confirm, dialog]
}
