"""Roborock stand-in for HomeManager's tests (tests/ha_fake). It replaces the
real Roborock integration: install it only in a disposable Home Assistant.
The robots come from the `hm_fake:` configuration; see hm_fake/roborock_fake.py."""

from ..hm_fake.roborock_fake import async_setup, async_setup_entry, async_unload_entry

__all__ = ["async_setup", "async_setup_entry", "async_unload_entry"]
