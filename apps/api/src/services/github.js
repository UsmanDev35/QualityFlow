import { Octokit } from '@octokit/rest'

const token = process.env.GITHUB_TOKEN
const owner = process.env.GITHUB_OWNER
const repo = process.env.GITHUB_REPO
const octokit = token ? new Octokit({ auth: token, request: { timeout: 10000 } }) : null
export const configured = Boolean(octokit && owner && repo)

export async function githubConnection() {
  if (!configured) return { configured: false, connected: false }
  const { data } = await octokit.rest.repos.get({ owner, repo })
  return { configured: true, connected: true, repository: data.full_name, defaultBranch: data.default_branch }
}
export async function workflows() {
  const { data } = await octokit.rest.actions.listRepoWorkflows({ owner, repo, per_page: 50 })
  return data.workflows.map(({ id, name, path, state, html_url }) => ({
    id,
    name,
    path,
    state,
    url: html_url,
  }))
}
export async function branchHead(branch) {
  const { data } = await octokit.rest.repos.getBranch({ owner, repo, branch })
  return data.commit.sha
}

export async function workflowReadiness() {
  const [variables, runners, managedWorkflows] = await Promise.allSettled([
    octokit.rest.actions.listRepoVariables({ owner, repo, per_page: 100 }),
    octokit.rest.actions.listSelfHostedRunnersForRepo({ owner, repo, per_page: 100 }),
    octokit.rest.actions.listRepoWorkflows({ owner, repo, per_page: 100 }),
  ])
  const enabled =
    variables.status === 'fulfilled'
      ? Object.fromEntries(variables.value.data.variables.map(({ name, value }) => [name, value]))
      : null
  const matchingRunner =
    runners.status === 'fulfilled' &&
    runners.value.data.runners.some(
      (runner) =>
        runner.status === 'online' &&
        ['self-hosted', 'linux', 'qualityflow-isolated'].every((label) =>
          runner.labels.some((item) => item.name.toLowerCase() === label),
        ),
    )
  return {
    attestation: !enabled
      ? 'Configuration unavailable'
      : enabled.ENABLE_ATTESTATIONS === 'true'
        ? 'ready'
        : 'Enable attestations first',
    azure:
      enabled?.ENABLE_AZURE_OIDC === 'true' && enabled.AZURE_CLIENT_ID && enabled.AZURE_TENANT_ID
        ? 'Azure configuration requires verification'
        : 'Configuration required',
    selfHosted:
      runners.status !== 'fulfilled'
        ? 'Runner status unavailable'
        : enabled?.ENABLE_SELF_HOSTED_DEMO === 'true' && matchingRunner
          ? 'ready'
          : 'Runner required',
    dependabot:
      managedWorkflows.status !== 'fulfilled'
        ? 'Workflow status unavailable'
        : managedWorkflows.value.data.workflows.some((workflow) => workflow.name === 'Dependabot Updates')
          ? 'GitHub managed workflow'
          : 'No managed workflow reported',
  }
}
function pageInfo(headers, page, items) {
  return { page, hasNext: /rel="next"/.test(headers.link || ''), count: items.length }
}
export async function branches(page = 1) {
  const { data, headers } = await octokit.rest.repos.listBranches({ owner, repo, per_page: 100, page })
  const { data: repository } = page === 1 ? await octokit.rest.repos.get({ owner, repo }) : { data: null }
  const items = data.map(({ name, commit }) => ({ name, sha: commit.sha }))
  if (repository?.default_branch && !items.some((item) => item.name === repository.default_branch)) {
    items.unshift({ name: repository.default_branch, sha: '' })
  }
  return {
    items,
    defaultBranch: repository?.default_branch,
    ...pageInfo(headers, page, data),
  }
}
export async function commits(branch, page = 1) {
  const { data, headers } = await octokit.rest.repos.listCommits({
    owner,
    repo,
    sha: branch,
    per_page: 100,
    page,
  })
  return {
    items: data.map(({ sha, commit, html_url }) => ({
      sha,
      shortSha: sha.slice(0, 7),
      message: commit.message.split('\n')[0],
      date: commit.author?.date || commit.committer?.date,
      url: html_url,
    })),
    ...pageInfo(headers, page, data),
  }
}
export async function runs({ branch, headSha, status, event, page = 1, workflowId } = {}) {
  const params = {
    owner,
    repo,
    ...(branch && { branch }),
    ...(headSha && { head_sha: headSha }),
    ...(status && status !== 'all' && { status }),
    ...(event && { event }),
    per_page: 100,
    page,
  }
  const { data, headers } = workflowId
    ? await octokit.rest.actions.listWorkflowRuns({ ...params, workflow_id: workflowId })
    : await octokit.rest.actions.listWorkflowRunsForRepo(params)
  const items = data.workflow_runs.map(
    ({
      id,
      workflow_id,
      event,
      name,
      status,
      conclusion,
      head_branch,
      head_sha,
      created_at,
      updated_at,
      html_url,
    }) => ({
      id,
      workflowId: workflow_id,
      event,
      name,
      status,
      conclusion,
      branch: head_branch,
      sha: head_sha,
      createdAt: created_at,
      updatedAt: updated_at,
      url: html_url,
    }),
  )
  return { items, totalCount: data.total_count, ...pageInfo(headers, page, items) }
}
export async function jobs(runId) {
  const { data } = await octokit.rest.actions.listJobsForWorkflowRun({
    owner,
    repo,
    run_id: runId,
    per_page: 100,
  })
  return data.jobs.map(
    ({ id, name, status, conclusion, started_at, completed_at, runner_name, runner_group_name, steps }) => ({
      id,
      name,
      status,
      conclusion,
      startedAt: started_at,
      completedAt: completed_at,
      runnerName: runner_name,
      runnerGroupName: runner_group_name,
      steps:
        steps?.map(({ name: step, status: state, conclusion: result, number }) => ({
          name: step,
          status: state,
          conclusion: result,
          number,
        })) || [],
    }),
  )
}
export async function runDetails(runId) {
  const { data } = await octokit.rest.actions.getWorkflowRun({ owner, repo, run_id: runId })
  return {
    id: data.id,
    name: data.name,
    status: data.status,
    conclusion: data.conclusion,
    branch: data.head_branch,
    sha: data.head_sha,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    url: data.html_url,
  }
}
export async function artifacts(runId) {
  const { data } = await octokit.rest.actions.listWorkflowRunArtifacts({
    owner,
    repo,
    run_id: runId,
    per_page: 100,
  })
  return data.artifacts.map(({ id, name, size_in_bytes, expired, created_at, expires_at }) => ({
    id,
    name,
    sizeBytes: size_in_bytes,
    expired,
    createdAt: created_at,
    expiresAt: expires_at,
  }))
}
export async function releases() {
  const { data } = await octokit.rest.repos.listReleases({ owner, repo, per_page: 30 })
  return data.map(({ id, tag_name, name, draft, prerelease, published_at, html_url }) => ({
    id,
    tag: tag_name,
    name,
    draft,
    prerelease,
    publishedAt: published_at,
    url: html_url,
  }))
}
export async function deployments() {
  const { data } = await octokit.rest.repos.listDeployments({ owner, repo, per_page: 30 })
  return data.map(({ id, environment, ref, sha, created_at }) => ({
    id,
    environment,
    ref,
    sha,
    createdAt: created_at,
  }))
}
export async function dispatchWorkflow(workflowId, inputs, ref, expectedSha) {
  const headSha = await branchHead(ref)
  if (headSha !== expectedSha) {
    const error = new Error('Selected commit is no longer the branch HEAD. Refresh the commit list.')
    error.status = 409
    throw error
  }
  await octokit.rest.actions.createWorkflowDispatch({ owner, repo, workflow_id: workflowId, ref, inputs })
  return {
    accepted: true,
    workflowId,
    ref,
    sha: expectedSha,
    message: 'GitHub accepted the dispatch request. Poll runs for status.',
  }
}
export async function rerun(runId) {
  await octokit.rest.actions.reRunWorkflow({ owner, repo, run_id: runId })
  return { accepted: true, runId, message: 'GitHub accepted the rerun request.' }
}
export async function cancel(runId) {
  await octokit.rest.actions.cancelWorkflowRun({ owner, repo, run_id: runId })
  return { accepted: true, runId, message: 'GitHub accepted the cancellation request.' }
}
