"""Sensors of a fake ESPHome node (for example a sound level sensor)."""

from ..hm_fake.sensor import async_setup_node_entry as async_setup_entry

__all__ = ["async_setup_entry"]
