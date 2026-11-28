"""Domain errors. ``ytstats.http`` maps each class to an HTTP status code."""


class InputError(ValueError):
    """The request is invalid (bad URL, bad ID, unsupported language). Maps to HTTP 400."""


class UpstreamError(RuntimeError):
    """YouTube or the network failed to deliver data. Maps to HTTP 502."""
