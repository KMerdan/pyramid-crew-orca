"""The checkpoint is the last persisted zero-based index, or -1 before the first row."""
import os


def last_index(stream):
    return len(stream.readlines()) - 1


def append(stream, records, stop):
    for index, row in enumerate(records, 1):
        stream.write(row)
        stream.flush()
        os.fsync(stream.fileno())
        if index == stop:
            os._exit(75)
