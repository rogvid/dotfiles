---
name: code-defaults
description: Rogvi's defaults for Python, command-line scripts and web pages (bash, uv scripts, loguru, textual, React, Tailwind, shadcn). Use when writing any of these.
---

# Code defaults

Project configuration takes precedence over these.
For a whole new web app, its stack, deploys and monitoring, the `web-app-stack` skill has the decisions.

## Python

- `uv` for environments, package management and one-off scripts.
- `loguru` for logging.
- `textual` for TUIs.

## Command-line scripts

- Prefer bash.
- When the job is complex or bash cannot do it, write a Python script, always as a `uv` script (https://docs.astral.sh/uv/guides/scripts/#declaring-script-dependencies) that starts like this:

```bash
#!/usr/bin/env -S uv run --script
# vim: set ft=python:
# -*- mode: python -*-
# language: python
# /// script
# requires-python = ">=3.12"
# dependencies = [
    <add dependencies here/>
# ]
# ///
<add script code after this block/>
```

## Web

Each of these holds unless there is a very good reason not to:

- React + Tailwind CSS for websites.
- Components from libraries such as [shadcn](https://ui.shadcn.com/) rather than custom-built ones.
- One `styles.css` for styling.
- One HTML page for a conceptual prototype.
