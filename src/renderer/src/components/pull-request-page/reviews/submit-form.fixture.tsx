import { defineFixture } from '../../../component-fixtures/component-fixture'
import { PRReviewSubmitForm } from './submit-form'

export const form = defineFixture({
  width: 420,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PRReviewSubmitForm
        repoPath="/fixture/sample-repo"
        repoId="fixture-repo"
        prNumber={12}
        onSubmitted={() => {}}
      />
    </div>
  )
})
