"""
Script: feature_copy.py
Purpose:
    Hold the main business logic for copying a feature class from one geodatabase to another,
    then optionally applying post-copy actions such as adding Global IDs, enabling editor tracking,
    and registering as versioned.
"""

import arcpy  # Import ArcPy for geodatabase and dataset management operations.

from config import CopyFeatureConfig  # Import the immutable configuration object used by the workflow.
from geodatabase import (  # Import reusable geodatabase helpers so this file stays focused on business logic.
    build_output_name,
    describe_path,
    get_parent_container,
    has_global_id,
    is_feature_dataset,
    resolve_target_feature_dataset,
    validate_exists,
)
from logger import log, log_section  # Import shared logging helpers for readable console output.



def get_source_parent_dataset_name(source_fc: str) -> str:  # Define a function that finds the source feature dataset name that contains the source feature class.
    return describe_path(source_fc).path.split("\\")[-1]  # Describe the source feature class, read its parent path, and return only the last path segment.



def delete_existing_output(target_feature_dataset: str, out_name: str) -> None:  # Define a function that deletes an existing output if overwrite is intended.
    with arcpy.EnvManager(workspace=target_feature_dataset):  # Temporarily set the workspace to the target feature dataset for short-name operations.
        if arcpy.Exists(out_name):  # Check whether an object with the output name already exists in the target feature dataset.
            log(f"Deleting existing target: {out_name}")  # Inform the operator that the old target is being removed.
            arcpy.management.Delete(out_name)  # Delete the existing target object so the copy can proceed cleanly.



def copy_feature_class(source_fc: str, target_feature_dataset: str, out_name: str) -> str:  # Define a function that performs the actual feature class copy.
    with arcpy.EnvManager(workspace=target_feature_dataset):  # Temporarily set the workspace to the target feature dataset.
        log("Copying feature class...")  # Tell the operator that the copy step is starting.
        arcpy.management.CopyFeatures(source_fc, out_name)  # Copy the source feature class into the target feature dataset using the short output name.
        out_fc = describe_path(out_name).catalogPath  # Resolve the full catalog path of the newly created output feature class.

    log(f"Output FC             : {out_fc}")  # Print the full catalog path of the new output feature class.
    return out_fc  # Return the full catalog path for downstream processing.



def ensure_global_ids(out_fc: str) -> None:  # Define a function that adds Global IDs when the output does not already have them.
    log("Checking Global IDs...")  # Tell the operator that the Global ID inspection step is starting.
    parent_path = get_parent_container(out_fc)  # Find the parent container of the output feature class.

    if is_feature_dataset(parent_path):  # Check whether the parent container is a feature dataset.
        if not has_global_id(out_fc):  # Check whether the output feature class is missing a GlobalID field.
            log(f"Adding Global IDs to feature dataset: {parent_path}")  # Inform the operator that Global IDs will be added through the feature dataset container.
            arcpy.management.AddGlobalIDs(parent_path)  # Add Global IDs at the feature dataset level.
            log("Global IDs added through feature dataset.")  # Confirm that the Global ID operation completed.
        else:  # Handle the case where Global IDs already exist.
            log("Global ID already exists on output feature class. Skipped.")  # Inform the operator that no action was necessary.
    else:  # Handle the case where the output is not inside a feature dataset.
        if not has_global_id(out_fc):  # Check again whether the output feature class is missing a GlobalID field.
            log(f"Adding Global IDs to feature class: {out_fc}")  # Inform the operator that Global IDs will be added directly to the feature class.
            arcpy.management.AddGlobalIDs(out_fc)  # Add Global IDs directly to the output feature class.
            log("Global IDs added to feature class.")  # Confirm the direct Global ID operation completed.
        else:  # Handle the case where Global IDs already exist on the feature class.
            log("Global ID already exists on output feature class. Skipped.")  # Inform the operator that no Global ID action was needed.



def enable_editor_tracking(dataset_path: str) -> None:  # Define a function that enables editor tracking on the output dataset.
    log("Enabling editor tracking...")  # Tell the operator that editor tracking is about to be enabled.
    arcpy.management.EnableEditorTracking(  # Call the ArcPy geoprocessing tool that enables editor tracking.
        in_dataset=dataset_path,  # Supply the target dataset to receive editor tracking.
        creator_field="CREATED_USER",  # Use or create the field that stores the original creator username.
        creation_date_field="CREATED_DATE",  # Use or create the field that stores the creation date and time.
        last_editor_field="LAST_EDITED_USER",  # Use or create the field that stores the most recent editor username.
        last_edit_date_field="LAST_EDITED_DATE",  # Use or create the field that stores the most recent edit date and time.
        add_fields="ADD_FIELDS",  # Tell ArcPy to create the fields if they do not already exist.
        record_dates_in="UTC",  # Store date values in UTC so timestamps are consistent across environments.
    )



def register_as_versioned(dataset_path: str) -> None:  # Define a function that registers the output as versioned.
    parent_path = get_parent_container(dataset_path)  # Determine the parent container of the output dataset.

    if is_feature_dataset(parent_path):  # Check whether the dataset lives inside a feature dataset.
        arcpy.management.RegisterAsVersioned(parent_path)  # Register the feature dataset as versioned so contained classes follow that model.
        log(f"Registered feature dataset as versioned: {parent_path}")  # Confirm the registration target and completion.
    else:  # Handle the case where the output is a standalone feature class.
        arcpy.management.RegisterAsVersioned(dataset_path)  # Register the standalone feature class as versioned.
        log(f"Registered feature class as versioned: {dataset_path}")  # Confirm the registration target and completion.



def run_copy_process(config: CopyFeatureConfig) -> None:  # Define the main orchestration function for the feature copy workflow.
    arcpy.env.overwriteOutput = config.overwrite_output  # Apply the overwrite setting from the configuration to the ArcPy environment.

    log_section("START COPY PROCESS")  # Print a section header so the run start is easy to identify in the console.
    log(f"Source FC   : {config.source_fc}")  # Print the full source feature class path.
    log(f"Owner Conn  : {config.owner_conn}")  # Print the target owner connection path.

    validate_exists(config.source_fc, "Source feature class")  # Fail early if the source feature class does not exist.
    validate_exists(config.owner_conn, "Owner connection")  # Fail early if the target owner connection file does not exist.

    source_parent_name = get_source_parent_dataset_name(config.source_fc)  # Determine the source feature dataset name from the source feature class.
    log(f"Source parent dataset name: {source_parent_name}")  # Print the discovered source parent dataset name.

    target_container = resolve_target_feature_dataset(config.owner_conn, source_parent_name)  # Find the matching feature dataset in the target geodatabase.

    validate_exists(target_container, "Target feature dataset")  # Fail early if the resolved target feature dataset path is not accessible.
    if not is_feature_dataset(target_container):  # Double-check that the resolved target really is a feature dataset.
        raise RuntimeError(f"Target is not a feature dataset: {target_container}")  # Stop execution with a descriptive error if the target is wrong.

    out_name = build_output_name(config.requested_out_name, config.owner_conn)  # Validate and simplify the requested output feature class name.

    log(f"Requested output name : {config.requested_out_name}")  # Print the original requested output name from configuration.
    log(f"Simple output name    : {out_name}")  # Print the validated short output name actually used in the workspace.
    log(f"Target FD             : {target_container}")  # Print the final target feature dataset path.

    delete_existing_output(target_container, out_name)  # Remove any pre-existing output with the same name when overwrite is enabled.
    out_fc = copy_feature_class(config.source_fc, target_container, out_name)  # Perform the feature class copy and capture the full output path.

    if config.add_global_ids:  # Check whether the configuration requests Global ID handling.
        ensure_global_ids(out_fc)  # Add Global IDs when they are missing.
    else:  # Handle the case where Global ID processing is intentionally disabled.
        log("AddGlobalIDs skipped.")  # Inform the operator that Global ID processing was skipped.

    if config.enable_editor_tracking:  # Check whether editor tracking should be enabled.
        enable_editor_tracking(out_fc)  # Enable editor tracking on the output feature class.
    else:  # Handle the case where editor tracking is intentionally disabled.
        log("EnableEditorTracking skipped.")  # Inform the operator that editor tracking was skipped.

    if config.register_as_versioned:  # Check whether the output should be registered as versioned.
        register_as_versioned(out_fc)  # Register the output or parent feature dataset as versioned.
    else:  # Handle the case where versioning should not be applied.
        log("RegisterAsVersioned skipped.")  # Inform the operator that version registration was skipped.

    log_section("PROCESS COMPLETED SUCCESSFULLY")  # Print a closing section header to indicate the workflow finished successfully.
