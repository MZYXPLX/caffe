# Unpacks the APK's arm64 libraries next to the installed app (run.mjs explains why).
set -e
dir=$(dirname "$(pm path "$1" | cut -d: -f2)")
unzip -oq "$dir/base.apk" 'lib/arm64-v8a/*' -d /data/local/tmp/e2e-unzip
cp /data/local/tmp/e2e-unzip/lib/arm64-v8a/*.so "$dir/lib/arm64/"
rm -rf /data/local/tmp/e2e-unzip
chmod 755 "$dir"/lib/arm64/*.so
restorecon -R "$dir/lib"
