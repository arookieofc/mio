import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { TextField } from '../../components/composer-input/TextField'
import { pressedStyle } from '../../theme/mobile-theme'
import { splitReviewerList } from '../item-detail/mobile-tasks-reviewer-linear'
import type { ConnectionPresentationModel } from '../screen-state/use-mobile-tasks-connection-presentation'
import { getGitHubReviewerRows } from './mobile-tasks-hosted-review'

type ReviewSource = 'item' | 'project'
type ReviewerEditorModel = Pick<
  ConnectionPresentationModel,
  | 'colors'
  | 'styles'
  | 'mutatingStatus'
  | 'projectMutating'
  | 'setItemReviewersDraft'
  | 'setProjectReviewersDraft'
  | `${ReviewSource}${'ReviewerCandidates' | 'SelectedReviewerLogins' | 'AssignableUsersLoading' | 'AssignableUsersError' | 'ReviewersDraft'}`
>

type MobileGitHubReviewerEditorProps = {
  model: ReviewerEditorModel
  source: ReviewSource
  detail?: Parameters<typeof getGitHubReviewerRows>[0]
  onRequest: (logins?: string[]) => void
  copy: {
    noReviewers: string
    loading: string
    noSuggestions: string
    placeholder: string
    request: string
  }
}

export function MobileGitHubReviewerEditor({
  model,
  source,
  detail,
  onRequest,
  copy
}: MobileGitHubReviewerEditorProps): React.JSX.Element {
  const { colors, styles } = model
  const candidates = model[`${source}ReviewerCandidates`]
  const selectedLogins = model[`${source}SelectedReviewerLogins`]
  const loading = model[`${source}AssignableUsersLoading`]
  const error = model[`${source}AssignableUsersError`]
  const draft = model[`${source}ReviewersDraft`]
  const saving = source === 'project' ? model.projectMutating : model.mutatingStatus
  const onDraftChange =
    source === 'project' ? model.setProjectReviewersDraft : model.setItemReviewersDraft
  const rows = detail ? getGitHubReviewerRows(detail) : undefined
  return (
    <>
      {rows &&
        (rows.length === 0 ? (
          <Text style={styles.detailMuted}>{copy.noReviewers}</Text>
        ) : (
          rows.map((reviewer) => (
            <View key={reviewer.login} style={styles.reviewerRow}>
              <View style={styles.reviewerAvatar}>
                <Text style={styles.reviewerAvatarText}>
                  {reviewer.login.slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={styles.reviewerInfo}>
                <Text style={styles.reviewerName} numberOfLines={1}>
                  {reviewer.login}
                </Text>
                {reviewer.name ? (
                  <Text style={styles.reviewerMeta} numberOfLines={1}>
                    {reviewer.name}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.reviewerState}>{reviewer.stateLabel}</Text>
            </View>
          ))
        ))}
      {loading ? (
        <View style={styles.detailLoadingInline}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
          <Text style={styles.detailMuted}>{copy.loading}</Text>
        </View>
      ) : error ? (
        <Text style={styles.detailError}>{error}</Text>
      ) : candidates.length === 0 ? (
        <Text style={styles.detailMuted}>{copy.noSuggestions}</Text>
      ) : (
        <View style={styles.chipRow}>
          {candidates.map((user) => {
            const selected = selectedLogins.has(user.login.trim().toLowerCase())
            return (
              <Pressable
                key={user.login}
                style={({ pressed }) => [
                  styles.detailChip,
                  selected ? styles.detailChipSelected : undefined,
                  pressed && pressedStyle
                ]}
                disabled={saving || selected}
                onPress={() => onRequest([user.login])}
              >
                <View style={styles.issueTypeChipContent}>
                  {selected ? <Check size={12} color={colors.accentBlue} /> : null}
                  <Text style={styles.detailChipText}>{user.login}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
      <TextField
        value={draft}
        onChangeText={onDraftChange}
        placeholder={copy.placeholder}
        autoCapitalize="none"
      />
      <Pressable
        style={({ pressed }) => [styles.inlineSaveButton, pressed && pressedStyle]}
        disabled={saving || splitReviewerList(draft).length === 0}
        onPress={() => onRequest()}
      >
        <Text style={styles.inlineSaveText}>{copy.request}</Text>
      </Pressable>
    </>
  )
}
