"""
Script: helpers.py
Purpose:
    Hold small general-purpose helper functions that do not directly perform geodatabase work.
    These helpers keep repeated string and path operations in one place.
"""

import os  # Import the standard os module for safe path handling.



def normalize_dataset_name(name: str) -> str:  # Define a function that normalizes dataset names for comparison.
    return name.lower().split(".")[-1]  # Convert the name to lowercase, split off any owner/schema prefix, and return only the final name part.



def get_basename(path: str) -> str:  # Define a helper that returns the last path segment from a filesystem path.
    return os.path.basename(path)  # Return the base name portion of the path.
