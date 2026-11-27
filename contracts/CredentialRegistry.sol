// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CredentialRegistry
 * @notice On-chain registry for academic credential fingerprints.
 * @dev The PDF is NOT stored on-chain. The issuer's frontend calculates
 *      the Keccak-256 hash of the exact PDF bytes and passes that hash here.
 *
 * Roles:
 * - owner: the wallet that deployed the contract; manages issuer permissions
 * - authorized issuer: a wallet allowed to create new credentials, and to
 *   revoke the credentials it issued for as long as it stays authorized
 * - student/holder: the wallet stored as the credential's studentAddress
 * - verifier: anyone; credential records and status are publicly readable
 *
 * Privacy:
 * Do not put student names, email addresses, student numbers, grades,
 * private notes, or PDF contents in this contract. All state is public.
 */
contract CredentialRegistry {
    uint256 public constant MAX_TITLE_BYTES = 100;

    /// @notice Admin wallet that deployed this contract.
    /// @dev This MVP deliberately keeps ownership fixed to the deployer.
    address public immutable owner;

    /**
     * @dev The fields deliberately match the team's shared credential record.
     * issuedAt is the Unix timestamp (seconds) at which issueCredential ran.
     */
    struct Credential {
        bytes32 credentialId;
        address studentAddress;
        address issuerAddress;
        bytes32 documentHash;
        string title;
        uint64 issuedAt;
        bool revoked;
    }

    // Credential data is private at the Solidity visibility level; it is still
    // publicly readable through getCredential and observable on the blockchain.
    mapping(bytes32 => Credential) private _credentials;

    // A separate existence mapping is needed because an unused struct slot
    // contains default values and must not be mistaken for a real credential.
    mapping(bytes32 => bool) private _credentialExists;

    // Student wallet => all credential IDs issued to that wallet.
    // Revoked credentials remain in this list so the issuance history is kept.
    mapping(address => bytes32[]) private _studentCredentialIds;

    // Only wallets marked true here may call issueCredential.
    mapping(address => bool) public authorizedIssuers;

    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);

    event CredentialIssued(
        bytes32 indexed credentialId,
        address indexed studentAddress,
        address indexed issuerAddress,
        bytes32 documentHash,
        string title,
        uint64 issuedAt
    );

    event CredentialRevoked(
        bytes32 indexed credentialId,
        address indexed revokedBy
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only the contract admin can do this");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /**
     * @notice Authorize a wallet to issue future credentials.
     * @param issuer Wallet to authorize.
     * @dev Only the contract owner/admin may manage the issuer allowlist.
     */
    function addIssuer(address issuer) external onlyOwner {
        require(issuer != address(0), "Issuer address cannot be zero");
        require(!authorizedIssuers[issuer], "Issuer is already authorized");

        authorizedIssuers[issuer] = true;
        emit IssuerAdded(issuer);
    }

    /**
     * @notice Remove a wallet's permission to issue new credentials.
     * @param issuer Wallet to remove from the issuer allowlist.
     * @dev Existing records are not changed and stay valid. The removed wallet
     *      loses every privilege: it can no longer issue and can no longer
     *      revoke the credentials it created earlier. Only the admin can
     *      revoke them from then on. If the wallet is authorized again, it
     *      regains the right to revoke its own earlier credentials.
     */
    function removeIssuer(address issuer) external onlyOwner {
        require(issuer != address(0), "Issuer address cannot be zero");
        require(authorizedIssuers[issuer], "Issuer is not authorized");

        authorizedIssuers[issuer] = false;
        emit IssuerRemoved(issuer);
    }

    /**
     * @notice Register a credential for a student wallet.
     * @param id Unique bytes32 credential identifier; it cannot be reused.
     * @param student Wallet address of the credential holder.
     * @param hash Keccak-256 hash of the exact PDF bytes.
     * @param credentialTitle Generic, non-sensitive title (maximum 100 bytes).
     * @dev The caller is recorded as issuerAddress. The frontend, not this
     *      contract, reads and hashes the PDF file.
     */
    function issueCredential(
        bytes32 id,
        address student,
        bytes32 hash,
        string calldata credentialTitle
    ) external {
        require(authorizedIssuers[msg.sender], "Caller is not an authorized issuer");
        require(id != bytes32(0), "Credential ID cannot be zero");
        require(!_credentialExists[id], "Credential ID has already been used");
        require(student != address(0), "Student address cannot be zero");
        require(hash != bytes32(0), "Document hash cannot be zero");
        require(bytes(credentialTitle).length > 0, "Title cannot be empty");
        require(
            bytes(credentialTitle).length <= MAX_TITLE_BYTES,
            "Title must be at most 100 bytes"
        );
        require(block.timestamp <= type(uint64).max, "Timestamp exceeds uint64");

        uint64 issueTimestamp = uint64(block.timestamp);

        _credentials[id] = Credential({
            credentialId: id,
            studentAddress: student,
            issuerAddress: msg.sender,
            documentHash: hash,
            title: credentialTitle,
            issuedAt: issueTimestamp,
            revoked: false
        });

        _credentialExists[id] = true;
        _studentCredentialIds[student].push(id);

        emit CredentialIssued(
            id,
            student,
            msg.sender,
            hash,
            credentialTitle,
            issueTimestamp
        );
    }

    /**
     * @notice Revoke an existing credential without deleting or rewriting it.
     * @param id Credential ID to revoke.
     * @dev Allowed callers: the contract owner/admin, or the original issuer
     *      while that wallet is still an authorized issuer.
     */
    function revokeCredential(bytes32 id) external {
        require(_credentialExists[id], "Credential does not exist");

        Credential storage credential = _credentials[id];
        require(
            msg.sender == owner ||
                (msg.sender == credential.issuerAddress && authorizedIssuers[msg.sender]),
            "Only the original issuer or admin can revoke"
        );
        require(!credential.revoked, "Credential is already revoked");

        credential.revoked = true;
        emit CredentialRevoked(id, msg.sender);
    }

    /**
     * @notice Read a credential record.
     * @param id Credential ID to look up.
     * @return The complete seven-field credential record.
     * @dev Reverts for an unknown ID. Check credentialExists first when the
     *      caller wants to display a friendly 'not found' result.
     */
    function getCredential(bytes32 id)
        external
        view
        returns (Credential memory)
    {
        require(_credentialExists[id], "Credential does not exist");
        return _credentials[id];
    }

    /**
     * @notice Check whether a credential ID has ever been issued.
     * @param id Credential ID to check.
     */
    function credentialExists(bytes32 id) external view returns (bool) {
        return _credentialExists[id];
    }

    /**
     * @notice List all credential IDs associated with a student wallet.
     * @param student Student/holder wallet address.
     * @return IDs in issuance order. Revoked IDs are intentionally included.
     */
    function getCredentialsByStudent(address student)
        external
        view
        returns (bytes32[] memory)
    {
        return _studentCredentialIds[student];
    }
}
