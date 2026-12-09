import type { ConnectionPresentationModel } from '../screen-state/use-mobile-tasks-connection-presentation'
import { isBrokenCheck } from '../../../../src/shared/source-control/checks/pr-checks-fix-prompt'
import { SHOW_MOBILE_PROJECT_REVIEW_PANELS } from '../task-list/mobile-tasks-options'
import { getGitHubReviewSummary } from '../hosted-review/mobile-tasks-hosted-review'
import { MobileGitHubReviewerEditor } from '../hosted-review/MobileGitHubReviewerEditor'
import { projectRowType } from '../item-detail/mobile-tasks-item-mapping'
import { MobileGitHubFileReviewCard } from '../hosted-review/MobileGitHubFileReviewCard'
import { View, Text, Pressable } from 'react-native'
import { pressedStyle } from '../../theme/mobile-theme'
import { ExternalLink } from 'lucide-react-native'
import { openExternalLink } from '../../platform/external-links/external-link'

export function renderMobileTasksProjectReviewPanels(model: ConnectionPresentationModel) {
  const {
    colors,
    styles,
    t,
    addProjectGitHubFileReviewComment,
    projectMutating,
    projectRowDetail,
    projectRowHostedRepo,
    projectRowItem,
    refreshProjectGitHubChecks,
    requestProjectGitHubReviewers,
    rerunProjectGitHubChecks,
    toggleProjectGitHubFileExpansion,
    toggleProjectGitHubFileViewed
  } = model
  if (!projectRowItem) {
    return null
  }
  return SHOW_MOBILE_PROJECT_REVIEW_PANELS &&
    projectRowItem.itemType === 'PULL_REQUEST' &&
    projectRowDetail?.provider === 'github' &&
    projectRowHostedRepo ? (
    <>
      <View style={styles.detailSection}>
        <View style={styles.detailSectionHeader}>
          <Text style={styles.detailSectionTitle}>
            {t('tasks.projectReviewPanels.reviewers', 'Reviewers')}
          </Text>
          <Text style={styles.detailSectionMeta}>{getGitHubReviewSummary(projectRowDetail)}</Text>
        </View>
        <MobileGitHubReviewerEditor
          model={model}
          source="project"
          detail={projectRowDetail}
          onRequest={(...args) => void requestProjectGitHubReviewers(projectRowItem, ...args)}
          copy={{
            noReviewers: t('tasks.projectReviewPanels.noReviewers', 'No reviewers requested.'),
            loading: t('tasks.projectReviewPanels.loadingReviewers', 'Loading reviewers...'),
            noSuggestions: t(
              'tasks.projectReviewPanels.noSuggestions',
              'No reviewer suggestions found.'
            ),
            placeholder: t('tasks.projectReviewPanels.requestReviewers', 'Request reviewers'),
            request: t('tasks.projectReviewPanels.requestReview', 'Request review')
          }}
        />
      </View>

      {projectRowType(projectRowItem) === 'pr' ? (
        <View style={styles.detailSection}>
          <View style={styles.detailSectionHeader}>
            <Text style={styles.detailSectionTitle}>
              {t('tasks.projectReviewPanels.checks', 'Checks')}
            </Text>
            <View style={styles.inlineActionRow}>
              <Pressable
                style={({ pressed }) => [styles.inlineSaveButtonCompact, pressed && pressedStyle]}
                disabled={projectMutating}
                onPress={() => void refreshProjectGitHubChecks(projectRowItem)}
              >
                <Text style={styles.inlineSaveText}>{t('common.refresh', 'Refresh')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.inlineSaveButtonCompact, pressed && pressedStyle]}
                disabled={projectMutating || !projectRowDetail.checks.some(isBrokenCheck)}
                onPress={() => void rerunProjectGitHubChecks(projectRowItem, true)}
              >
                <Text style={styles.inlineSaveText}>
                  {t('tasks.rerunUnsuccessful', 'Retry checks')}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.inlineSaveButtonCompact, pressed && pressedStyle]}
                disabled={projectMutating || projectRowDetail.checks.length === 0}
                onPress={() => void rerunProjectGitHubChecks(projectRowItem, false)}
              >
                <Text style={styles.inlineSaveText}>
                  {t('tasks.projectReviewPanels.rerunAll', 'Rerun all')}
                </Text>
              </Pressable>
            </View>
          </View>
          {projectRowDetail.checks.length === 0 ? (
            <Text style={styles.detailMuted}>
              {t('tasks.projectReviewPanels.noChecks', 'No checks found.')}
            </Text>
          ) : (
            projectRowDetail.checks.map((check) => (
              <Pressable
                key={`${check.name}:${check.status}:${check.url ?? ''}`}
                style={({ pressed }) => [
                  styles.fileActionRow,
                  pressed && { backgroundColor: colors.translucentFill }
                ]}
                disabled={!check.url}
                onPress={() => {
                  if (check.url) {
                    void openExternalLink(check.url)
                  }
                }}
              >
                <Text style={styles.detailLine} numberOfLines={2}>
                  {check.name} · {check.conclusion ?? check.status}
                </Text>
                {check.url ? <ExternalLink size={14} color={colors.textSecondary} /> : null}
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      {projectRowDetail.files.length > 0 ? (
        <View style={styles.detailSection}>
          <Text style={styles.detailSectionTitle}>
            {t('tasks.projectReviewPanels.changedFiles', 'Changed files')}
          </Text>
          {projectRowDetail.files.map((file) => (
            <MobileGitHubFileReviewCard
              key={file.path}
              file={file}
              model={model}
              saving={projectMutating}
              canMarkViewed={Boolean(projectRowDetail.pullRequestId)}
              onExpand={() => void toggleProjectGitHubFileExpansion(projectRowItem, file)}
              onToggleViewed={() => void toggleProjectGitHubFileViewed(projectRowItem, file)}
              onSubmitComment={(line) =>
                void addProjectGitHubFileReviewComment(projectRowItem, file, line)
              }
              copy={{
                hide: t('tasks.projectReviewPanels.hideFile', 'Hide'),
                view: t('tasks.projectReviewPanels.viewFile', 'View'),
                markViewed: t('tasks.projectReviewPanels.markViewed', 'Mark viewed'),
                markUnviewed: t('tasks.projectReviewPanels.markUnviewed', 'Mark unviewed'),
                binary: t('tasks.projectReviewPanels.binaryFile', 'Binary file.'),
                unavailable: t(
                  'tasks.projectReviewPanels.fileUnavailable',
                  'File contents unavailable.'
                )
              }}
            />
          ))}
        </View>
      ) : null}
    </>
  ) : null
}
