const formats = ["image/jpeg", "image/png", "image/webp"];
export const accepted = formats.join(",");
export function validFiles(files) {
  return (
    files.length <= 3 &&
    files.every(
      (file) => formats.includes(file.type) && file.size <= 5 * 1024 * 1024,
    )
  );
}
export async function makeArchive(issue, files) {
  const { zipSync, strToU8 } = await import("fflate");
  const entries = { "issue.txt": strToU8(issue) };
  for (const [i, file] of files.entries())
    entries["screenshot-" + (i + 1) + "." + file.type.split("/")[1]] =
      new Uint8Array(await file.arrayBuffer());
  return new Blob([zipSync(entries, { level: 0 })], {
    type: "application/zip",
  });
}
