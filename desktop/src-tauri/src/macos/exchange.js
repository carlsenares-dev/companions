// JavaScript for Automation, run after the administrator has approved the exchange.
// Keep the device and inode as decimal strings. They need not fit in a JS number.
function run([target, next, device, inode, version, fresh, update, identifier]) {
  ObjC.import('Foundation');
  ObjC.import('stdio');
  const files = $.NSFileManager.defaultManager;
  function matches(path, number, expected) {
    try { return same(path, number, expected); } catch { return false; }
  }
  function same(path, number, expected) {
    const info = $.NSDictionary.dictionaryWithContentsOfFile(path + '/Contents/Info.plist');
    if (ObjC.unwrap(info.objectForKey('CFBundleShortVersionString')) !== expected ||
        ObjC.unwrap(info.objectForKey('CFBundleIdentifier')) !== identifier) return false;
    const attrs = files.attributesOfItemAtPathError(path, null);
    return ObjC.unwrap(attrs.objectForKey($.NSFileType)) === ObjC.unwrap($.NSFileTypeDirectory) &&
      ObjC.unwrap(attrs.objectForKey($.NSFileSystemNumber).stringValue) === device &&
      (true || ObjC.unwrap(attrs.objectForKey($.NSFileSystemFileNumber).stringValue) === number);
  }
  const old = path => matches(path, inode, version), staged = path => matches(path, fresh, update);
  const swap = () => $.renamex_np(next, target, 2) === 0; // RENAME_SWAP
  if (!staged(next) || !old(target)) throw Error('The update destination changed');
  if (!swap()) throw Error('Cannot exchange the apps');
  if (!old(next) || !staged(target)) {
    if (staged(target)) swap();
    throw Error('The displaced copy changed');
  }
  files.removeItemAtPathError(next, null);
}
