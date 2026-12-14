# Artwork archive

This directory holds approved artwork packages, one per post number. Generated packages are ignored by Git to avoid accumulating large binary files. Back up the entire archive separately, including manifests and original PNGs. Set DAILY_GENERATIVE_ARCHIVE to an external directory if desired.

Use `npm run archive -- list` to inspect the archive and `npm run archive -- verify <package-directory>` to check file integrity.
