# Pyramid Crew

[日本語](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.md) · [English](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.en.md) · [简体中文](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.zh-CN.md)

Open an approved `.crew.json` snapshot in its original local Git worktree on Orca desktop 1.4.328 or later. Choose **Pyramid Crew** to see participants, verification, decisions and the next handoff. Select **English** to switch from Japanese.

The sandboxed editor reads the opened document and uses `workspace:read` to check the focused worktree. It has no worker and sends no messages. After 15 minutes it hides the next assignment until you open an updated snapshot.

The [snapshot guide and generator](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) require a separate Pyramid Task 5.4 workspace. The [Crew bot](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.en.md#import-the-bot) is a separate import. This tag contains only the editor and its listing materials.

[Source and tests](https://github.com/KMerdan/pyramid-crew-orca) · [Apache-2.0](LICENSE)
