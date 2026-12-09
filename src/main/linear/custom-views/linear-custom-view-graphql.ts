import { MIO_ISSUE_FIELDS, MIO_PROJECT_FIELDS } from '../projects/linear-project-graphql'

const CUSTOM_VIEW_FIELDS = `      id
      name
      description
      modelName
      color
      icon
      shared
      slugId
      createdAt
      updatedAt
      team {
        id
        name
        key
      }
      owner {
        id
        displayName
        avatarUrl
      }
      creator {
        id
        displayName
        avatarUrl
      }`
const CUSTOM_VIEW_LIST_FIELDS = CUSTOM_VIEW_FIELDS.replace(/^/gm, '  ')

export const CUSTOM_VIEWS_QUERY = `
  query MioLinearCustomViews(
    $first: Int,
    $filter: CustomViewFilter,
    $orderBy: PaginationOrderBy
  ) {
    customViews(first: $first, filter: $filter, orderBy: $orderBy) {
      nodes {
${CUSTOM_VIEW_LIST_FIELDS}
      }
      pageInfo {
        hasNextPage
      }
    }
  }
`

export const CUSTOM_VIEW_QUERY = `
  query MioLinearCustomView($id: String!) {
    customView(id: $id) {
${CUSTOM_VIEW_FIELDS}
    }
  }
`

export const CUSTOM_VIEW_ISSUES_QUERY = `
  query MioLinearCustomViewIssues(
    $id: String!,
    $first: Int,
    $after: String,
    $orderBy: PaginationOrderBy
  ) {
    customView(id: $id) {
      id
      modelName
      issues(first: $first, after: $after, orderBy: $orderBy) {
        nodes {
          ${MIO_ISSUE_FIELDS}
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`

export const CUSTOM_VIEW_PROJECTS_QUERY = `
  query MioLinearCustomViewProjects($id: String!, $first: Int, $orderBy: PaginationOrderBy) {
    customView(id: $id) {
      id
      modelName
      projects(first: $first, orderBy: $orderBy) {
        nodes {
          ${MIO_PROJECT_FIELDS}
        }
        pageInfo {
          hasNextPage
        }
      }
    }
  }
`
