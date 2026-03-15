"""
Script: main.py
Purpose:
    Serve as the entry point for the ArcPy feature class copy framework.
    This file creates the configuration object, launches the workflow,
    and handles top-level exception reporting.
"""

import traceback  # Import traceback so full stack traces can be printed when errors occur.

from config import CopyFeatureConfig  # Import the immutable configuration class that holds workflow settings.
from feature_copy import run_copy_process  # Import the main orchestration function for the copy workflow.
from logger import log  # Import the shared logger for consistent console messages.



def main() -> None:  # Define the application entry function.
    config = CopyFeatureConfig(  # Create the read-only configuration object for this run.
        owner_conn=r"D:\GISDev01\CopyFeatureClass\GIS@GDB_RGIS.sde",  # Set the destination owner connection file.
        source_fc=r"D:\GISDev01\CopyFeatureClass\OSA@GDBDEV_TGIS.sde\GIS.Environment\GIS.StreamClassification",  # Set the source feature class to copy.
        requested_out_name="StreamClassification",  # Set the desired output feature class name.
        register_as_versioned=False,  # Choose not to register the output as versioned in this example.
        overwrite_output=True,  # Allow deletion and replacement of an existing output object.
        enable_editor_tracking=True,  # Enable editor tracking after the copy completes.
        add_global_ids=True,  # Add Global IDs if they are missing on the output.
    )

    try:  # Start a protected block so any unexpected runtime error can be reported cleanly.
        run_copy_process(config)  # Run the end-to-end feature copy workflow using the supplied configuration.
    except Exception as ex:  # Catch any unhandled exception raised by the workflow.
        log("FAILED")  # Print a simple failure marker for quick visibility.
        log(str(ex))  # Print the main exception message.
        log(traceback.format_exc())  # Print the full traceback to help diagnose the error.



if __name__ == "__main__":  # Check whether this file is being run directly rather than imported.
    main()  # Execute the main entry function.
