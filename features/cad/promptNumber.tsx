'use client'

import { useState } from 'react'
import { Button, Input, closeModal, openModal } from '@/components/ui'

function NumberForm({
  label,
  defaultValue,
  confirmLabel,
  cancelLabel,
  invalidLabel,
  onCancel,
  onConfirm,
}: {
  label: string
  defaultValue: number
  confirmLabel: string
  cancelLabel: string
  invalidLabel: string
  onCancel: () => void
  onConfirm: (value: number) => void
}) {
  const [raw, setRaw] = useState(String(defaultValue))
  const [error, setError] = useState('')

  const submit = () => {
    const n = Number(raw)
    if (!Number.isFinite(n)) {
      setError(invalidLabel)
      return
    }
    onConfirm(n)
  }

  return (
    <div className='flex flex-col gap-2'>
      <label className='flex flex-col gap-1 text-[11px]'>
        <span>{label}</span>
        <Input
          size='sm'
          value={raw}
          autoFocus
          onChange={(e) => {
            setRaw(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
        />
      </label>
      {error ? <p className='text-[11px] text-red-700 dark:text-red-400'>{error}</p> : null}
      <div className='flex justify-end gap-2'>
        <Button size='sm' onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button size='sm' onClick={submit}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  )
}

export function promptCadNumber(opts: {
  title: string
  label: string
  confirmLabel: string
  cancelLabel: string
  invalidLabel: string
  value: number
}): Promise<Nullable<number>> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (v: Nullable<number>) => {
      if (settled) return
      settled = true
      resolve(v)
    }
    const id = openModal({
      title: opts.title,
      dismissible: true,
      showClose: true,
      widthClassName: 'w-[min(320px,calc(100vw-2rem))]',
      content: (
        <NumberForm
          label={opts.label}
          defaultValue={opts.value}
          confirmLabel={opts.confirmLabel}
          cancelLabel={opts.cancelLabel}
          invalidLabel={opts.invalidLabel}
          onCancel={() => {
            finish(null)
            closeModal(id)
          }}
          onConfirm={(value) => {
            if (!Number.isFinite(value)) return
            finish(value)
            closeModal(id)
          }}
        />
      ),
      onClose: () => finish(null),
    })
  })
}
