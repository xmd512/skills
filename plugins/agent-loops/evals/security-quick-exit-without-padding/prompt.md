---
max_turns: 8
allowed_tools: [Skill, Read, Glob, Grep]
tags: [security, triage]
---
You're the Principal Security Engineer. Review PR #91 "Docs: fix a typo and darken the footer text for contrast" before QA. Work from this diff (synthetic) and write out what you would post.

```diff
--- a/README.md
+++ b/README.md
@@ -3,3 +3,3 @@
-Run `pnpm dev` to start the developement server.
+Run `pnpm dev` to start the development server.
--- a/src/app/globals.css
+++ b/src/app/globals.css
@@ -41,3 +41,3 @@
 .footer {
-  color: #6b7280;
+  color: #4b5563;
 }
```
