import type { OrcaWorkerApi } from 'orca/worker'

export default function activate(orca: OrcaWorkerApi) {
  orca.log('Crew worker ready')
}
