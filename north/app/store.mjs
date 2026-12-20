import { blank, validate } from './trip.mjs'
let db
let unreadable = false,
  brokenRevision
const scope = 'north-public-v2'
export async function openStore() {
  if (window.NorthPocket) return validate(window.NorthPocket)
  db = await new Promise((ok, fail) => {
    const r = indexedDB.open(scope, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('trip')
    r.onerror = () => fail(r.error)
    r.onsuccess = () => {
      const connection = r.result
      connection.onversionchange = () => connection.close()
      ok(connection)
    }
  })
  return readStore()
}
export function readStore() {
  return new Promise((ok, fail) => {
    const q = db.transaction('trip').objectStore('trip').get('current')
    q.onsuccess = () => {
      try {
        const data = q.result ? validate(q.result) : blank()
        if (!Number.isSafeInteger(data.rev) || data.rev < 0) throw Error('无法读取本机版本')
        unreadable = false
        ok(data)
      } catch (err) {
        unreadable = true
        brokenRevision = q.result?.rev
        fail(err)
      }
    }
    q.onerror = () => fail(q.error)
  })
}
export async function write(st, recovering = false) {
  if (window.NorthPocket) {
    window.NorthPocket = st
    return
  }
  if (!db) throw Error('浏览器存储受限，请导出备份')
  if (unreadable && !recovering) throw Error('原有数据无法读取，已保留。可从备份恢复')
  await new Promise((ok, fail) => {
    const tx = db.transaction('trip', 'readwrite'),
      store = tx.objectStore('trip'),
      q = store.get('current')
    let conflict = false
    q.onsuccess = () => {
      if (unreadable ? q.result?.rev !== brokenRevision : (q.result?.rev || 0) !== st.rev - 1) {
        conflict = true
        tx.abort()
        return
      }
      store.put(st, 'current')
    }
    tx.oncomplete = () => {
      unreadable = false
      ok()
    }
    tx.onabort = () =>
      fail(
        Error(conflict ? '另一个窗口已更新。请重新打开后再编辑' : '未能保存，请检查剩余空间或导出备份'),
      )
  })
}
export function prefs(next) {
  try {
    if (!window.NorthPocket) {
      if (next) localStorage.setItem(scope, JSON.stringify(next))
      else return JSON.parse(localStorage.getItem(scope)) || {}
    }
  } catch {}
  return {}
}
