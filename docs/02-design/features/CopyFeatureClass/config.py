"""
Script: config.py
Purpose:
    Store all user-editable configuration values for the ArcPy feature class copy framework.
    This file keeps settings separate from business logic so the workflow is easier to maintain,
    reuse, and troubleshoot.
"""

from dataclasses import dataclass  # Import dataclass so Python can automatically build the constructor and helper methods.


@dataclass(frozen=True)  # Create an immutable configuration class so values cannot be changed accidentally after creation.
class CopyFeatureConfig:  # Define a simple settings container for the copy process.
    owner_conn: str  # Path to the target SDE connection file that points to the owner schema in the destination geodatabase.
    source_fc: str  # Full catalog path of the source feature class that will be copied.
    requested_out_name: str  # Desired output name for the copied feature class in the target feature dataset.
    register_as_versioned: bool = False  # Decide whether the output should be registered as versioned after copy.
    overwrite_output: bool = True  # Decide whether existing output with the same name should be deleted and replaced.
    enable_editor_tracking: bool = True  # Decide whether editor tracking fields should be added or enabled on the output.
    add_global_ids: bool = True  # Decide whether Global IDs should be added when they are missing.
