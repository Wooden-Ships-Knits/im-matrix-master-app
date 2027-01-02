"""The assistant: a person asks inside the app and Claude answers.

Asked for on 31 Dec 2026. What each part is:

    skill.md    what Claude is told about the data and about editing it
    graph.py    the app's data as things and the links between them
    tables.py   the same data as rows, to filter, count and add up
    edits.py    a change somebody asked for, tried out and later saved
    tools.py    what Claude may call: the three above, and nothing else
    chat.py     the conversation: asking Claude, running its tools, keeping it

Claude never writes to the database. It hands over a list of changes, the
person reads it as "was -> now" and presses Save, and the save runs through
the code every other save runs through, under that person's own account.
"""
