"""
Script: geodatabase.py
Purpose:
    Provide reusable ArcPy geodatabase utility functions such as validation, description,
    feature dataset discovery, output-name normalization, and Global ID inspection.
    This file centralizes common geodatabase operations so business logic stays cleaner.
"""

import arcpy  # Import ArcPy for geodatabase and feature class operations.

from helpers import normalize_dataset_name  # Import the dataset-name normalization helper for name matching.
from logger import log  # Import the shared logger so utility functions can write consistent messages.



def validate_exists(path: str, label: str) -> None:  # Define a function that validates whether a path exists in ArcGIS.
    if not arcpy.Exists(path):  # Check whether ArcPy can see the provided dataset, connection, or container.
        raise RuntimeError(f"{label} does not exist: {path}")  # Raise a descriptive error if the path is missing.



def describe_path(path: str):  # Define a thin wrapper around arcpy.Describe for readability and reuse.
    return arcpy.Describe(path)  # Return the ArcPy Describe object for the supplied path.



def is_feature_dataset(path: str) -> bool:  # Define a function that checks whether a given path is a feature dataset.
    try:  # Start a protected block because Describe can fail on invalid or inaccessible paths.
        return describe_path(path).dataType == "FeatureDataset"  # Return True only if the ArcGIS data type is FeatureDataset.
    except Exception:  # Catch any error that occurs during description.
        return False  # Return False when the path cannot be described as a feature dataset.



def get_parent_container(dataset_path: str) -> str:  # Define a function that returns the parent container of a dataset.
    return describe_path(dataset_path).path  # Use ArcPy Describe to return the parent path that contains the dataset.



def list_feature_datasets(workspace: str) -> list[str]:  # Define a function that lists all visible feature datasets in a workspace.
    with arcpy.EnvManager(workspace=workspace):  # Temporarily set the ArcPy workspace so list operations target the correct geodatabase.
        return arcpy.ListDatasets("*", "Feature") or []  # Return all feature datasets, or an empty list when none are found.



def resolve_target_feature_dataset(owner_workspace: str, desired_name: str) -> str:  # Define a function that finds the matching target feature dataset by name.
    datasets = list_feature_datasets(owner_workspace)  # Read the visible feature datasets from the target owner workspace.

    log("Visible feature datasets in target workspace:")  # Print a heading so the operator can see what ArcPy discovered.
    for ds in datasets:  # Loop through each discovered feature dataset.
        log(f"  {ds}")  # Print the dataset name for troubleshooting and transparency.

    desired_norm = normalize_dataset_name(desired_name)  # Normalize the desired dataset name for case-insensitive and prefix-insensitive comparison.

    for ds in datasets:  # Loop through the discovered datasets again to find a match.
        if normalize_dataset_name(ds) == desired_norm:  # Compare the normalized candidate name against the normalized desired name.
            desc = describe_path(ds)  # Describe the matching dataset so the real catalog path can be returned.
            log(f"Matched dataset name : {ds}")  # Print the matched visible dataset name.
            log(f"Matched catalogPath  : {desc.catalogPath}")  # Print the fully qualified catalog path.
            log(f"Matched dataType     : {desc.dataType}")  # Print the data type for confirmation.
            return desc.catalogPath  # Return the true catalog path to the target feature dataset.

    raise RuntimeError(  # Raise an error when no matching target feature dataset could be found.
        f"Could not find target feature dataset matching '{desired_name}'. "  # Explain which desired dataset name was searched for.
        f"Visible datasets: {datasets}"  # Include the visible datasets to make troubleshooting easier.
    )



def get_simple_table_name(name: str, workspace: str) -> str:  # Define a function that extracts the simple object name from a validated table name.
    parsed = arcpy.ParseTableName(name, workspace)  # Parse the name into its ArcGIS components based on the workspace.
    return parsed.split(",")[-1].strip()  # Return the final object-name portion with surrounding whitespace removed.



def build_output_name(requested_out_name: str, workspace: str) -> str:  # Define a function that validates and simplifies the requested output name.
    validated_name = arcpy.ValidateTableName(requested_out_name, workspace)  # Ask ArcPy to convert the requested name into a valid table name for the target workspace.
    return get_simple_table_name(validated_name, workspace)  # Return only the simple object name that can be used inside the target workspace.



def has_global_id(dataset_path: str) -> bool:  # Define a function that checks whether a dataset already contains a GlobalID field.
    return any(field.type == "GlobalID" for field in arcpy.ListFields(dataset_path))  # Return True if any field is of type GlobalID, otherwise False.
