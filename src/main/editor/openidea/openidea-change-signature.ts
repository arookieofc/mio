import type { OpenIdeaMethodSignature } from '../../../shared/rpc-contract/editor/openidea-change-signature'
import type {
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../shared/rpc-contract/editor/openidea-params'
import type { startOpenIdeaServer } from './openidea-server'
import { OpenIdeaWorkspaceEdit, type WorkspaceEdit } from './openidea-workspace-edit'

type Server = ReturnType<typeof startOpenIdeaServer>
type Method = Omit<OpenIdeaMethodSignature, 'throwsTypes'> & {
  methodIdentifier: string
  exceptions: { type: string; typeHandleIdentifier: string }[]
}
type CheckedRefactoring = {
  problems: { severity: 'info' | 'warning' | 'error' | 'fatal'; message: string }[]
  edit: WorkspaceEdit | null
  confirmation: string | null
}
type ChangeOperation = Extract<
  OpenIdeaDocumentOperation,
  { kind: 'prepareChangeSignature' | 'previewChangeSignature' }
>
type Lease = { edit?: OpenIdeaWorkspaceEdit; changeSignature?: SignatureRefactoring }

class SignatureRefactoring {
  private warning?: { signature: string; confirmation: string }

  constructor(
    readonly version: number,
    readonly pos: OpenIdeaPosition,
    readonly method: Method
  ) {}

  describe(): OpenIdeaMethodSignature {
    const { modifier, methodName, returnType, parameters, exceptions } = this.method
    return {
      modifier,
      methodName,
      returnType,
      parameters,
      throwsTypes: exceptions.map((e) => e.type)
    }
  }

  async preview(
    server: Server,
    doc: number,
    op: Extract<ChangeOperation, { kind: 'previewChangeSignature' }>,
    request: number
  ) {
    const { delegate, ...signature } = op.signature
    const known = new Set(this.method.parameters.map((p) => p.originalIndex))
    for (const p of signature.parameters) {
      if (p.originalIndex === -1 ? !p.defaultValue : !known.delete(p.originalIndex)) {
        throw new Error('The new signature has an invalid parameter or missing default value.')
      }
    }
    const pending = JSON.stringify(op.signature)
    const confirmation =
      op.acceptWarnings && this.warning?.signature === pending ? this.warning.confirmation : null
    if (op.acceptWarnings && !confirmation) {
      throw new Error('The signature or its warnings changed. Preview the changes again.')
    }
    this.warning = undefined
    const result = await server.invoke<CheckedRefactoring>(
      'lsp_change_signature',
      {
        doc,
        pos: this.pos,
        signature: { ...this.method, ...signature },
        delegate,
        confirmation,
        request
      },
      75_000
    )
    const error = result.problems.find((p) => p.severity === 'fatal' || p.severity === 'error')
    if (error) {
      throw new Error(error.message)
    }
    if (result.confirmation) {
      this.warning = { signature: pending, confirmation: result.confirmation }
    }
    return result
  }
}

export async function runChangeSignature(
  server: Server,
  root: string,
  lease: Lease,
  doc: number,
  op: ChangeOperation,
  request: number
): Promise<OpenIdeaDocumentResult> {
  if (op.kind === 'prepareChangeSignature') {
    lease.changeSignature = undefined
    const method = await server.invoke<Method>(
      'lsp_signature_info',
      { doc, pos: op.pos, request },
      75_000
    )
    if (!method.returnType) {
      throw new Error('Place the caret on a Java method declaration to change its signature.')
    }
    lease.changeSignature = new SignatureRefactoring(op.version, op.pos, method)
    return { kind: 'changeSignatureForm', signature: lease.changeSignature.describe() }
  }
  const refactoring = lease.changeSignature
  if (!refactoring || refactoring.version !== op.version) {
    throw new Error('The method signature has changed. Reopen Change Signature.')
  }
  lease.edit = undefined
  const result = await refactoring.preview(server, doc, op, request)
  if (result.confirmation) {
    return { kind: 'changeSignatureWarnings', messages: result.problems.map((p) => p.message) }
  }
  if (!result.edit?.files.length) {
    throw new Error('No changes were produced for this signature.')
  }
  const edit = await OpenIdeaWorkspaceEdit.prepare(root, result.edit)
  lease.edit = edit
  return { kind: 'workspaceEditPreview', ticket: edit.ticket, files: edit.files, hasCommand: false }
}

export type SignatureRefactoringLease = Lease
