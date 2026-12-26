// Only release assets from the project's fixed GitHub repository are accepted.
function parseRelease(text, installedBuild) {
    var release = JSON.parse(text);
    if (!release || !/^\d+\.\d+\.\d+$/.test(release.version) ||
        typeof release.version !== "string" || !Number.isSafeInteger(release.build) ||
        release.build < 1 || typeof release.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(release.sha256 || ""))
        throw new Error("Некорректное описание релиза");
    var tag = "v" + release.version + "-build" + release.build;
    var name = "recipes-" + release.version + "-build" + release.build + "-ubuntu-touch.click";
    return {
        version: release.version, build: release.build, sha256: release.sha256,
        available: release.build > installedBuild,
        url: "https://github.com/wadi-li/recipes/releases/download/" + tag + "/" + name
    };
}
if (typeof module !== "undefined" && module.exports) module.exports = {parseRelease: parseRelease};
