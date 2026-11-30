# Changesets

Describe each user-facing change with `pnpm changeset`. It asks for the bump (patch, minor or major) and a summary, and writes a file here. On `main`, the release workflow turns these files into a version bump and a CHANGELOG entry in a "Version packages" pull request. Merging that pull request publishes to npm.
