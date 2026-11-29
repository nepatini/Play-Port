function requireOwner(req, res, next) {
    if (req.user.role !== 'owner') {
        return res.status(403).json({ message: 'Library owner access required' })
    }

    next()
}

module.exports = { requireOwner }
