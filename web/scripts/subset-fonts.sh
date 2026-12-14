#!/bin/sh
# Optional, for regenerating the bundled WOFF2 files from the locked Fontsource
# packages. The normal production build uses the checked-in subsets.
set -eu
cd "$(dirname "$0")/.."
dir=node_modules/@fontsource-variable
chars='U+0020-007E,U+00A0,U+00B0-00B1,U+00B7,U+00C5,U+00D7,U+00E9,U+00F7,U+00FC,U+2010-2027,U+2030-2033,U+2039-203A,U+2190-2194,U+2212,U+FEFF'
for face in newsreader dm-sans; do
  pyftsubset "$dir/$face/files/$face-latin-standard-normal.woff2" \
    --unicodes="$chars" --flavor=woff2 --output-file="src/fonts/$face-latin.woff2"
done
# The only italic Newsreader text is the film title (both locales) and byline.
pyftsubset "$dir/newsreader/files/newsreader-latin-standard-italic.woff2" \
  --text='Nanoseconds Nanodetik Russell Young' --flavor=woff2 \
  --output-file='src/fonts/newsreader-credit.woff2'
