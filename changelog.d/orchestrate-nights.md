# Nights that do not wait for a click

- Changed: when Miles is away, `/orchestrate` merges nothing, because every merge asks him first and holds up everything else until he answers. Finished work waits for him, tested together.
- Changed: each worker gets its whole list before he goes, and every kind of command is tried while he is still there.
