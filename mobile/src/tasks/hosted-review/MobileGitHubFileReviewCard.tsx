import type { ComponentProps } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { pressedStyle } from '../../theme/mobile-theme'
import type { GitHubDetailFile } from '../mobile-tasks-provider-detail-types'
import type { ConnectionPresentationModel } from '../screen-state/use-mobile-tasks-connection-presentation'
import { GitHubPrFileDiff } from './MobileTasksPrFileDiff'

type ReviewFileState = Pick<
  ConnectionPresentationModel,
  | 'colors'
  | 'styles'
  | 'expandedPrFilePath'
  | 'prFileCommentDrafts'
  | 'prFileContents'
  | 'prFileLoadingPath'
  | 'setPrFileCommentDrafts'
>

export function MobileGitHubFileReviewCard({
  file,
  model,
  saving,
  canMarkViewed,
  onExpand,
  onToggleViewed,
  onSubmitComment,
  copy
}: {
  file: GitHubDetailFile
  model: ReviewFileState
  saving: boolean
  canMarkViewed: boolean
  onExpand: () => void
  onToggleViewed: () => void
  onSubmitComment: ComponentProps<typeof GitHubPrFileDiff>['onSubmitComment']
  copy: {
    hide: string
    view: string
    markViewed: string
    markUnviewed: string
    binary: string
    unavailable: string
  }
}): React.JSX.Element {
  const {
    colors,
    styles,
    expandedPrFilePath,
    prFileCommentDrafts,
    prFileContents,
    prFileLoadingPath,
    setPrFileCommentDrafts
  } = model
  const expanded = expandedPrFilePath === file.path
  const contents = prFileContents[file.path]

  return (
    <View style={styles.fileCard}>
      <Pressable
        style={({ pressed }) => [
          styles.fileActionRow,
          pressed && { backgroundColor: colors.translucentFill }
        ]}
        disabled={saving}
        onPress={onExpand}
      >
        <Text style={styles.detailLine}>
          {file.path}
          {typeof file.additions === 'number' || typeof file.deletions === 'number'
            ? ` · +${file.additions ?? 0} -${file.deletions ?? 0}`
            : ''}
        </Text>
        <Text style={styles.detailSectionMeta}>{expanded ? copy.hide : copy.view}</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.inlineSaveButtonCompact, pressed && pressedStyle]}
        disabled={saving || !canMarkViewed}
        onPress={onToggleViewed}
      >
        <Text style={styles.inlineSaveText}>
          {file.viewerViewedState === 'VIEWED' ? copy.markUnviewed : copy.markViewed}
        </Text>
      </Pressable>
      {expanded ? (
        <View style={styles.filePreview}>
          {prFileLoadingPath === file.path ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : contents?.originalIsBinary || contents?.modifiedIsBinary ? (
            <Text style={styles.detailMuted}>{copy.binary}</Text>
          ) : contents ? (
            <GitHubPrFileDiff
              filePath={file.path}
              contents={contents}
              commentDrafts={prFileCommentDrafts}
              disabled={saving}
              onCommentDraftChange={(draftKey, next) =>
                setPrFileCommentDrafts((current) => ({ ...current, [draftKey]: next }))
              }
              onSubmitComment={onSubmitComment}
            />
          ) : (
            <Text style={styles.detailMuted}>{copy.unavailable}</Text>
          )}
        </View>
      ) : null}
    </View>
  )
}
