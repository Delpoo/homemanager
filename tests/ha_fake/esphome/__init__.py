"""ESPHome stand-in for HomeManager's tests (tests/ha_fake). It replaces the
real ESPHome integration: install it only in a disposable Home Assistant.
The nodes come from the `hm_fake:` configuration; see hm_fake/esphome_fake.py."""

from ..hm_fake.esphome_fake import async_setup_entry, async_unload_entry

__all__ = ["async_setup_entry", "async_unload_entry"]
