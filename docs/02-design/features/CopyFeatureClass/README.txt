CopyFeatureClass Framework
==========================

Purpose
-------
This folder contains a reusable ArcPy framework for copying a feature class from a source geodatabase
into a matching feature dataset in a target geodatabase.

Folder Structure
----------------
CopyFeatureClass/
    config.py
    logger.py
    helpers.py
    geodatabase.py
    feature_copy.py
    main.py
    README.txt

How to Use
----------
1. Update the paths in main.py.
2. Run main.py using the ArcGIS Pro Python environment.
3. Review console output for progress and any errors.

Notes
-----
- The scripts are heavily commented for learning and maintenance.
- The code assumes ArcPy is available.
- The matching target feature dataset is resolved by the source parent dataset name.
